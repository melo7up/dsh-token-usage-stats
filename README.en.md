# dsh-token-usage-stats

[English](README.en.md) | [简体中文](README.md)

![Token usage stats icon](icon.svg)

Click **Usage** at the bottom of the DSH sidebar to see token usage and API request counts across sessions. Set each model's rates and currency to also see separate spending estimates in CNY and USD.

This independent version, maintained by [melo7up](https://github.com/melo7up), is based on [jkStars/dsh-token-usage-stats](https://github.com/jkStars/dsh-token-usage-stats) `v0.3.15`. It is not an official upstream release. Thanks to jkStars for the original work. The original copyright notice and [MIT license](LICENSE) are retained.

## Changes from upstream v0.3.15

- **Context-compaction calls are counted**: when DSH compacts a long conversation it makes one extra model call to write the summary. That usage is stored in `compaction/summary` events and upstream ignored it. Requests, tokens, and cost now include those calls.
- **Auxiliary LLM calls and billed attempts**: persists observed auxiliary usage and counts attempts that report usage. Saved Timeline reports without a usage sample count as requests and are explicitly marked as missing usage; the plugin does not invent tokens or cost.
- **Cache-write token visibility**: surfaces `cacheWriteTokens` across the Token Breakdown bars, Tokens trend tooltip, and both the per-model and top-sessions tables.
- **DSH 0.3.x, 0.4.x, and React 19 support**: the browser bundle no longer inlines the React 18 JSX runtime; it uses the React 19 provided by the host.
- **Per-model billing currency**: each model is priced in CNY or USD, and the overview, charts, and top sessions are totaled per currency without conversion (see Config).
- **Three chart tabs**: Tokens trend, spending (CNY), and spending (USD) switch directly. The top sessions table has its own currency selector, independent of the chart.
- **Table layout**: the per-model and top-session tables share one set of column widths. Name columns are left-aligned, numeric columns right-aligned, and headers stay on one line. Long model, provider, and session names are truncated with an ellipsis and shown in full on hover. When the window is too narrow, only the table scrolls horizontally.

## Screenshots

### Usage dashboard

The overview shows spending by currency, API request count, total tokens, and output tokens. Below it are the trends, token breakdown, per-model stats, and top five sessions by spending. Session titles are redacted in the screenshot.

![Current dashboard showing separate currencies, three trend tabs, token breakdown, and two tables](docs/images/current-dashboard.webp)

### Model pricing settings

Click **价格配置** (Pricing settings) at the top right. Each model can use its own currency and either fixed or peak/off-peak rates. Rates shown here are configuration examples, not plugin defaults or official provider prices.

![Current pricing settings showing peak hours, per-model currencies, and fixed and peak/off-peak rates](docs/images/current-pricing.webp)

> Local usage and request counts come from DSH; local costs are estimates based on configured rates. For Today / All models, the CNY value uses the matching official invoice total when available, without adding the local estimate.

## Install

This version declares compatibility with DSH `^0.3.0-rc.1 || ^0.4.0-rc.1`, covering the 0.3.x and 0.4.x lines from their respective `rc.1` releases onward. DSH 0.5.x and later are not declared compatible.

### Option 1: Subscribe via DSH custom plugin index (Recommended)

No npm account required—install and update directly from GitHub:

1. Open DSH **Plugins** → enable **Custom plugin index** under Experimental plugins.
2. Open the **Discover** tab → click **Add index source** → paste:

```text
git+https://github.com/melo7up/dsh-token-usage-stats.git?ref=dsh-index
```

3. Find **Token usage stats** and click **Install** (or **Update** if you already installed it from GitHub).

> Note: the `dsh-token-usage-stats` package on npm is the upstream project, not this version.

### Option 2: Build and package from source

```sh
git clone https://github.com/melo7up/dsh-token-usage-stats.git
cd dsh-token-usage-stats
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
```

Add the generated `.tgz` file from the DSH plugin manager. If a plugin of the same name is installed, remove it first. The package of the same name on npm is the upstream project, not this version.

## Usage

- **Filter usage:** Start with today's hourly view, switch between the last 3, 7, or 30 days and all time, or filter by model. The all-time trend groups longer ranges into calendar weeks or months. The dashboard refreshes every 10 seconds; you can also refresh it manually.
- **View trends and rankings:** Switch directly between the tokens, CNY spending, and USD spending tabs. The currency selector in the top-five table changes the ranking without switching the trend tab. Spending in different currencies is shown separately, never converted or added together.

The plugin also provides the dashboard at `/token-usage-stats`, a JSON endpoint at `/api/token-usage-stats`, and the DSH service `ctx.tokenUsageStats`.

### Reconcile one day with the DeepSeek invoice

Export usage for **Harness (App-managed)** from the DeepSeek usage page and save the original ZIP as `usage_data.zip` in Downloads. From the repository directory, run the command below with the desired date in Beijing time (example: December 30, 2026):

```sh
python3 tools/import-deepseek-usage.py "$HOME/Downloads/usage_data.zip" --date 2026-12-30 --output "$HOME/.dsh/token-usage-official.json"
```

For Today / All models, the first cost card displays the matching Beijing day's total model and search charges in its CNY row. If the invoice lists just one model, its table row displays the same total; otherwise search charges remain in the overview total only. Other filters, trends, and per-session amounts still use local estimates. Each import replaces the previous one-day snapshot. Re-export and re-import to update the same day. Daily invoice totals cannot recover missing per-request usage.

## Config

Use model pricing settings to enter the rates per million tokens for uncached input, cache reads, cache writes, and reasoning/output. Confirm the currency for each model and click **保存并立即生效** (Save and apply immediately).

`config.pricing` holds per-model prices per million tokens. Set `currency: CNY` or `currency: USD` on each model rule; a model's `peak` and `offpeak` tiers share its currency. By default, peak hours are 09:00–12:00 and 14:00–18:00 Beijing time and weekends are off-peak. Flat prices apply at any time. The bundle ships CNY defaults for `deepseek-flash` and `deepseek-v4-pro`, with historical alias fallback.

After upgrading, confirm the currency of each existing model in the pricing settings. Existing rates and schedules are preserved; the old global `currency` label is not used as a default for a model. Unpriced or unconfirmed usage counts toward tokens and requests but not spending. Once saved, the current prices and currencies also apply when recalculating historical usage.

Example override in the profile's own `cordis.patch.yml`:

```yaml
- patch:
    - id: token-usage-stats
      config:
        pricing:
          deepseek-flash:
            currency: CNY
            peak:
              uncachedInputPerMillion: 2.0
              cacheReadPerMillion: 0.04
              cacheWritePerMillion: 0
              outputPerMillion: 8.0
            offpeak:
              uncachedInputPerMillion: 1.0
              cacheReadPerMillion: 0.02
              cacheWritePerMillion: 0
              outputPerMillion: 4.0
          gpt-6.2-sol:
            currency: USD
            uncachedInputPerMillion: 2
            cacheReadPerMillion: 0.1
            cacheWritePerMillion: 2.5
            outputPerMillion: 10
```

## Development and Release

```sh
pnpm install --frozen-lockfile
pnpm run build # tsc -> lib/types, tsdown -> lib/index.js + lib/client.js
pnpm test      # build first, then run aggregation and pricing regression tests
```

To release a new version, use the release script (bumps `version`, runs typecheck/build/tests, commits, and pushes to `main`):

```sh
pnpm run release                         # bump patch, e.g. 0.3.21 -> 0.3.22
pnpm run release -- minor                # bump minor, e.g. 0.3.21 -> 0.4.0
pnpm run release -- major                # bump major, e.g. 0.3.21 -> 1.0.0
pnpm run release -- 0.3.21 -m "message"  # explicit version and commit message
pnpm run release -- --dry-run            # preview without modifying or pushing
```

Once pushed to `main`:
- The local `release` script updates this repository's `dsh-index` branch `index.json`.
- GitHub Actions runs typecheck, build, and tests, creates the `vX.Y.Z` tag and GitHub Release, and refreshes this repository's `dsh-index` branch.

## Repository

Report issues with this version at [melo7up/dsh-token-usage-stats Issues](https://github.com/melo7up/dsh-token-usage-stats/issues).
