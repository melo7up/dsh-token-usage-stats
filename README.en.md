# dsh-token-usage-stats

[English](README.en.md) | [简体中文](README.md)

DSH web plugin: cross-session token usage, request count, and optional cost analytics (`ctx.tokenUsageStats`), with a self-contained dashboard page at `/token-usage-stats` (JSON feed at `/api/token-usage-stats`) and a sidebar footer entry opening the dashboard in an in-page modal.

This independent version, maintained by [melo7up](https://github.com/melo7up), is based on [jkStars/dsh-token-usage-stats](https://github.com/jkStars/dsh-token-usage-stats) `v0.3.15`. It is not an official upstream release. Thanks to jkStars for the original work. The original copyright notice and [MIT license](LICENSE) are retained.

## Upstream screenshots

These screenshots are from the original project. The current interface differs.

**Sidebar footer entry — click 「用量统计」 to open the dashboard**

![Usage entry](docs/images/usage-entry.png)

**Dashboard — today view** (cost stack, token trend, breakdown, per-model and top-session tables)

![Dashboard - today](docs/images/dashboard.png)

**Breakdown tooltip** (hover a bar for per-category details)

![Dashboard - cost tooltip](docs/images/dashboard-cost-tooltip.png)

**All-range daily view**

![Dashboard - all ranges](docs/images/dashboard-all.png)

> **Note**: Token usage and request counts come from local Harness sessions. Costs are estimates based on configured model rates, not provider invoices. Only DeepSeek rates ship by default; other models can be configured separately.

## Install

This version targets DSH `^0.3.0-rc.1`. Build and package it from source:

```sh
git clone https://github.com/melo7up/dsh-token-usage-stats.git
cd dsh-token-usage-stats
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
```

Add the generated `.tgz` file from the DSH plugin manager. If a plugin of the same name is installed, remove it first. The package of the same name on npm is the upstream project, not this version.

## Usage

Open the dashboard from the sidebar footer entry, or browse directly to `http://<host>:<port>/token-usage-stats`. The page defaults to today's hourly view and offers today / 3-day / 7-day / 30-day / all ranges, where the 7-day, 30-day, and all ranges show the daily view (the all-range view automatically downsamples to weekly or monthly intervals over longer spans). It auto-refreshes every 10 seconds. Costs are totaled separately in CNY and USD, without conversion. The spending chart has a tab for each currency, and the top sessions table has its own currency selector. Token and request counts are independent of currency.

## Config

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

## Development

```sh
pnpm install --frozen-lockfile
pnpm run build # tsc -> lib/types, tsdown -> lib/index.js + lib/client.js
pnpm test      # build first, then run aggregation and pricing regression tests
```

## Repository

Report issues with this version at [melo7up/dsh-token-usage-stats Issues](https://github.com/melo7up/dsh-token-usage-stats/issues).
