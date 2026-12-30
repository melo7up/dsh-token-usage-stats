#!/usr/bin/env python3
"""Import one Beijing calendar day from the official DeepSeek usage export."""

import argparse
import csv
import io
import json
import os
import re
import tempfile
import zipfile
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal, localcontext
from pathlib import Path


COMMON = "user_id start_time_iso end_time_iso model name"
AMOUNT = f"{COMMON} api_key_name api_key type price amount project_id project_name"
COST = f"{COMMON} wallet_type cost currency"
TOKEN_TYPES = {"output_tokens", "input_cache_miss_tokens", "input_cache_hit_tokens"}
MODEL = re.compile(r"deepseek-[a-z0-9][a-z0-9.-]{0,63}")
DAY = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
MIDNIGHT = "T00:00:00+08:00"
SEARCH = "tool-search"
MAX_BYTES = 16 * 1024 * 1024
MAX_SAFE = 2**53 - 1  # Counts exposed to the dashboard as JSON numbers.


class InvalidExport(ValueError):
    """A safe error message: never include CSV cell values."""


def day_rows(archive, kind, columns, day):
    entries = [x for x in archive.infolist() if x.filename.startswith(f"{kind}-") and x.filename.endswith(".csv")]
    if len(entries) != 1 or entries[0].file_size > MAX_BYTES:
        raise InvalidExport(f"expected one bounded {kind} CSV")
    with io.TextIOWrapper(archive.open(entries[0]), encoding="utf-8-sig", newline="") as source:
        rows = csv.DictReader(source, strict=True)
        if sorted(rows.fieldnames or []) != sorted(columns.split()):
            raise InvalidExport(f"unexpected {kind} columns")
        for row in rows:
            if None in row or None in row.values():
                raise InvalidExport(f"invalid {kind} CSV row")
            start, end = row["start_time_iso"], row["end_time_iso"]
            bucket = start[:10]
            try:
                if not DAY.fullmatch(bucket) or start != bucket + MIDNIGHT:
                    raise ValueError()
                next_day = date.fromisoformat(bucket) + timedelta(days=1)
                if end != next_day.isoformat() + MIDNIGHT:
                    raise ValueError()
            except (ValueError, OverflowError):
                raise InvalidExport(f"expected a complete Beijing calendar-day bucket in {kind} CSV") from None
            if bucket == day:
                yield row


def product(row):
    name, model = row["name"], row["model"]
    if (model == name and MODEL.fullmatch(model)) or (not model and name == SEARCH):
        return name
    raise InvalidExport("unexpected product in export")


def count(value):
    if not re.fullmatch(r"[0-9]{1,16}", value) or int(value) > MAX_SAFE:
        raise InvalidExport("invalid usage count")
    return int(value)


def money(value):
    if not re.fullmatch(r"[0-9]{1,16}(?:\.[0-9]{1,16})?", value):
        raise InvalidExport("invalid CNY decimal")
    return Decimal(value)


def json_money(value):
    number = float(value)
    if value > MAX_SAFE or Decimal(str(number)) != value:
        raise InvalidExport("CNY total exceeds JSON precision")
    return number


def import_day(source, day):
    if source.stat().st_size > MAX_BYTES:
        raise InvalidExport("archive too large")
    amounts = defaultdict(lambda: defaultdict(int))
    billed = defaultdict(Decimal)
    reconciled = defaultdict(Decimal)
    scopes, accounts = set(), set()
    amount_keys, invoice_keys = set(), set()
    with zipfile.ZipFile(source) as archive, localcontext() as ctx:
        ctx.prec = 64
        for row in day_rows(archive, "amount", AMOUNT, day):
            if row["api_key_name"] != "Harness" or row["project_name"] != "Harness 项目":
                raise InvalidExport("expected the Harness-managed scope")
            scopes.add((row["api_key"], row["project_id"]))
            accounts.add(row["user_id"])
            name, kind = product(row), row["type"]
            if kind not in ({"function_call"} if name == SEARCH else TOKEN_TYPES | {"request_count"}):
                raise InvalidExport("unknown amount type")
            quantity = count(row["amount"])
            if kind == "request_count":
                if row["price"]:
                    raise InvalidExport("unexpected price on request count amount")
                price = Decimal(0)
            else:
                price = money(row["price"])
            key = (name, kind, price)
            if key in amount_keys:
                raise InvalidExport("duplicate amount bucket")
            amount_keys.add(key)
            amounts[name][kind] += quantity
            # Reconcile at exported unit prices; only invoice totals go into the JSON.
            reconciled[name] += price * quantity

        for row in day_rows(archive, "cost", COST, day):
            accounts.add(row["user_id"])
            if row["currency"] != "CNY":
                raise InvalidExport("expected a CNY invoice")
            name, wallet = product(row), row["wallet_type"]
            if not wallet or (name, wallet) in invoice_keys:
                raise InvalidExport("missing or duplicate invoice wallet bucket")
            invoice_keys.add((name, wallet))
            billed[name] += money(row["cost"])

        if not amounts or amounts.keys() != billed.keys():
            raise InvalidExport("amount and cost products do not match for selected date")
        if len(scopes) != 1 or not all(next(iter(scopes))):
            raise InvalidExport("expected one distinct Harness-managed scope")
        if len(accounts) != 1 or "" in accounts:
            raise InvalidExport("amount and cost must contain the same single account")
        if billed != reconciled:
            raise InvalidExport("official invoice does not reconcile with amount rows")

        models = []
        for model, totals in sorted(amounts.items()):
            if model == SEARCH:
                continue
            if "request_count" not in totals or not TOKEN_TYPES.intersection(totals):
                raise InvalidExport("model amount rows must include request and token usage")
            models.append({
                "model": model,
                "requests": count(str(totals["request_count"])),
                "tokens": count(str(sum(totals[t] for t in TOKEN_TYPES))),
                "costCny": json_money(billed[model]),
            })
        return {
            "date": day,
            "models": models,
            "search": {"calls": count(str(amounts[SEARCH]["function_call"])), "costCny": json_money(billed[SEARCH])},
        }


def write_day(output, usage):
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=output.parent, delete=False) as stream:
            temporary = stream.name
            json.dump(usage, stream, allow_nan=False, indent=2)
            stream.write("\n")
        os.replace(temporary, output)
    finally:
        if temporary is not None and os.path.exists(temporary):
            os.unlink(temporary)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--date", required=True, help="Beijing calendar day (YYYY-MM-DD)")
    parser.add_argument("--output", required=True, type=Path, help="local JSON file to replace")
    args = parser.parse_args()
    try:
        if not DAY.fullmatch(args.date):
            raise InvalidExport("expected YYYY-MM-DD for --date")
        try:
            date.fromisoformat(args.date)
        except ValueError:
            raise InvalidExport("expected a calendar date for --date") from None
        if args.archive.resolve() == args.output.resolve():
            raise InvalidExport("output must differ from the source archive")
        write_day(args.output, import_day(args.archive, args.date))
    except InvalidExport as exc:
        parser.exit(1, f"Import rejected: {exc}.\n")
    except (OSError, UnicodeError, zipfile.BadZipFile, csv.Error, RuntimeError, NotImplementedError):
        parser.exit(1, "Import rejected: cannot read the official ZIP or write the output file.\n")


if __name__ == "__main__":
    main()
