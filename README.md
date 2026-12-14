# dsh-token-usage-stats

[简体中文](README.md) | [English](README.en.md)

DSH Web 插件：跨会话的 Token 用量、请求次数与可选成本统计（`ctx.tokenUsageStats`），自带独立仪表盘页面（`/token-usage-stats`，JSON 数据源 `/api/token-usage-stats`）以及侧边栏底部入口（页内模态框打开仪表盘）。

本项目基于 [jkStars/dsh-token-usage-stats](https://github.com/jkStars/dsh-token-usage-stats) 的 `v0.3.15` 二次开发，由 [melo7up](https://github.com/melo7up) 独立维护，非上游官方版本。感谢原作者 jkStars；保留原版权声明和 [MIT 许可证](LICENSE)。

## 上游截图

以下截图来自原项目，当前版本的界面有所不同。

**侧边栏底部入口 — 点击「用量统计」打开仪表盘**

![使用入口](docs/images/usage-entry.png)

**仪表盘 - 今天视图**（成本堆叠、token 趋势、构成占比、按模型与 TOP 对话表）

![仪表盘 - 今天](docs/images/dashboard.png)

**构成明细悬浮提示**（悬停柱子查看分类明细）

![仪表盘 - 悬浮提示](docs/images/dashboard-cost-tooltip.png)

**全部范围 - 按天视图**

![仪表盘 - 全部范围](docs/images/dashboard-all.png)

> **说明**：用量与请求数来自本地 Harness 会话，金额按已配置的模型单价估算，不是提供商出具的账单。随包仅提供 DeepSeek 默认单价，其他模型可自行配置。

## 安装

本分支面向 DSH `^0.3.0-rc.1`。从源码构建并打包：

```sh
git clone https://github.com/melo7up/dsh-token-usage-stats.git
cd dsh-token-usage-stats
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
```

在 DSH 的插件管理页添加生成的 `.tgz` 文件。如果已安装同名插件，先移除旧版本。npm 上的同名包是上游项目，并非本分支。

## 使用

从侧边栏底部入口打开仪表盘，或直接访问 `http://<host>:<port>/token-usage-stats`。

页面默认显示「今天」的按小时视图，可切换 今天 / 近 3 天 / 近 7 天 / 近 30 天 / 全部 范围，其中「近 7 天」、「近 30 天」和「全部」显示按天视图（「全部」在跨度较长时会自动按自然周或自然月折叠展示，确保图表清晰不拥挤）。每 10 秒自动刷新一次。费用按人民币和美元分别汇总，不做换汇；趋势卡片提供 CNY 和 USD 两个消费金额页签，TOP 5 对话旁可单独选择榜单币种。Token 和请求数不受币种影响。

## 配置

`config.pricing` 按模型配置每百万 Token 的价格；每条模型规则独立设置 `currency: CNY` 或 `currency: USD`。`peak` / `offpeak` 共用该币种。高峰默认为北京时间 09:00–12:00、14:00–18:00，默认周末全天按闲时；只配置平档价格的模型全天同价。随包提供的 `deepseek-flash` 与 `deepseek-v4-pro` 默认价格为人民币（兼容 `deepseek-v4-flash*` 历史别名）。

从旧版升级时，请在「模型价格策略配置」逐个确认已有模型的币种。已有单价和峰谷时段不会被改写；旧的全局 `currency` 只是显示标签，不会被自动当成模型的计费币种。没有价格或币种尚未确认的模型仍统计用量，但其用量不参与费用计算。保存后，当前价格和币种也用于复算历史用量。

在 profile 自己的 `cordis.patch.yml` 中覆盖示例：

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

## 开发

```sh
pnpm install --frozen-lockfile
pnpm run build # tsc -> lib/types, tsdown -> lib/index.js + lib/client.js
pnpm test      # 先构建，再跑用量汇总和计费回归测试
```

## 仓库与反馈

本分支的问题请提交到 [melo7up/dsh-token-usage-stats Issues](https://github.com/melo7up/dsh-token-usage-stats/issues)。
