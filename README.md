# dsh-token-usage-stats

[简体中文](README.md) | [English](README.en.md)

![Token 用量统计图标](icon.svg)

在 DSH 侧边栏底部点「用量统计」，即可查看跨会话的 Token 用量和 API 请求次数。配置各模型的计费币种和单价后，还可以分别查看人民币和美元的费用估算。

本项目基于 [jkStars/dsh-token-usage-stats](https://github.com/jkStars/dsh-token-usage-stats) 的 `v0.3.15` 二次开发，由 [melo7up](https://github.com/melo7up) 独立维护，非上游官方版本。感谢原作者 jkStars；保留原版权声明和 [MIT 许可证](LICENSE)。

## 相对上游 v0.3.15 的改动

- **补计上下文压缩调用**：DSH 压缩长对话时会额外调用一次模型来生成摘要，这部分用量记录在 `compaction/summary` 事件里，上游没有统计。现在这类调用也计入请求数、Token 和费用。
- **后台辅助调用与失败尝试统计**：持久化标题生成、时间线报告等辅助调用的已知用量，并统计带用量的 `assistant/attempt`。已保存但没记录到 Token 的时间线报告计入请求数，并标明「用量缺失」；不补造 Token 或费用。
- **补齐缓存写入展示**：在「Token 构成」、Tokens 趋势图 tooltip 以及「按模型统计」「消耗 TOP 5 对话」明细表中新增「缓存写入（`cacheWriteTokens`）」维度。
- **适配 DSH 0.3.x、0.4.x 与 React 19**：浏览器端不再打包 React 18 的 JSX 运行时，改用宿主提供的 React 19。
- **按模型设置计费币种**：每个模型单独选择 CNY 或 USD，概览、趋势和 TOP 5 按币种分开统计，不换汇、不相加（详见「配置」）。
- **趋势卡片三个页签**：「Tokens 趋势」「消费金额（CNY）」「消费金额（USD）」直接切换；「消耗 TOP 5 对话」有自己独立的币种下拉，两者互不影响。
- **表格排版**：「按模型统计」和「消耗 TOP 5 对话」共用一套列宽，名称列左对齐、数值列右对齐，表头保持单行；过长的模型名、Provider 和会话名用省略号显示，悬停可看全名；窗口不够宽时只在表格内横向滚动。

## 界面预览

### 用量仪表盘

概览展示分币种的已计价金额、API 请求次数、总 Tokens 和输出 Tokens。下面依次是趋势图、Token 构成、按模型统计和消耗 TOP 5 对话。截图中的会话标题已遮盖。

![当前用量仪表盘：分币种概览、三个趋势页签、Token 构成和两张明细表](docs/images/current-dashboard.webp)

### 模型价格策略配置

在仪表盘右上角点「价格配置」，每个模型可独立选择计费币种和「统一固定价格」或「分时峰谷计价」。截图中的价格是配置示例，不代表插件默认价或提供商官方定价。

![当前价格配置：高峰时段、模型币种、固定价格和分时峰谷计价](docs/images/current-pricing.webp)

> 本地用量与请求数来自 DSH；本地金额按配置的单价估算。「今天／全部模型」有当日官方账单时，金额卡的 CNY 直接显示官方总额，不与本地估算相加。

## 安装

本分支声明兼容 DSH `^0.3.0-rc.1 || ^0.4.0-rc.1`，覆盖从各自 `rc.1` 开始的 0.3.x 与 0.4.x 版本。暂不声明支持 DSH 0.5.x 或更高版本。

### 方式一：通过 DSH「自定义插件索引」订阅安装与更新（推荐）

无需 npm 账号，直接使用 GitHub 仓库订阅：

1. 打开 DSH **插件** → 左侧「实验性插件」中开启 **自定义插件索引**。
2. 切换到顶部 **发现** 标签页 → 点击 **添加索引源** → 粘贴以下地址保存：

```text
git+https://github.com/melo7up/dsh-token-usage-stats.git?ref=dsh-index
```

3. 在列表中找到 **Token 用量统计** 点击安装；后续有新版本时，**发现**页会直接显示 **更新** 按钮（兼容现有的 GitHub 安装，无需卸载重装）。

> 注意：npm 上同名的 `dsh-token-usage-stats` 是上游原作者项目，并非本分支。

### 方式二：从源码构建并本地打包

```sh
git clone https://github.com/melo7up/dsh-token-usage-stats.git
cd dsh-token-usage-stats
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
```

在 DSH 的插件管理页添加生成的 `.tgz` 文件。如果已安装同名插件，先移除旧版本。npm 上的同名包是上游项目，并非本分支。

## 使用

- **筛选用量**：从「今天」的按小时视图开始，可切换「近 3 天」「近 7 天」「近 30 天」「全部」，也可按模型筛选。「全部」跨度较长时，趋势会按自然周或自然月汇总。页面每 10 秒自动刷新，也可以点「刷新」。
- **查看趋势和排名**：直接切换「Tokens 趋势」「消费金额（CNY）」「消费金额（USD）」。在「消耗 TOP 5 对话」旁选择榜单币种，只改变排名依据，不切换趋势页签；同一会话的不同币种费用可分别显示，不换算、不相加。

插件还提供仪表盘页面 `/token-usage-stats`、JSON 接口 `/api/token-usage-stats` 和 DSH 服务 `ctx.tokenUsageStats`。

### 核对 DeepSeek 官方日账单

从 DeepSeek 用量页导出 **Harness (App-managed)** 的用量，将导出 ZIP 保存在「下载」目录并命名为 `usage_data.zip`。在仓库目录运行下方命令，`--date` 填写要核对的北京时间日期（示例为 2026 年 12 月 30 日）：

```sh
python3 tools/import-deepseek-usage.py "$HOME/Downloads/usage_data.zip" --date 2026-12-30 --output "$HOME/.dsh/token-usage-official.json"
```

选择「今天」和全部模型时，首张金额卡的 CNY 显示匹配北京时间当天的官方模型费与搜索费合计。账单只有一个模型时，该模型的金额格也直接显示合计；有多个模型时，搜索费只计入总额，不分摊。其他筛选、分时趋势和会话金额仍使用本地估算。每次导入替换上一份单日快照；新消费要重新导出、导入，日账单不能还原逐笔费用。

## 配置

在「模型价格策略配置」里维护每百万 Token 的未缓存输入、缓存命中读取、缓存写入和思考／输出单价。确认模型币种后点「保存并立即生效」。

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

## 开发与发布

```sh
pnpm install --frozen-lockfile
pnpm run build # tsc -> lib/types, tsdown -> lib/index.js + lib/client.js
pnpm test      # 先构建，再跑用量汇总和计费回归测试
```

发布新版本时，可直接使用一键脚本（自动递增版本号、执行类型检查/构建/测试、提交并推送到 `main`）：

```sh
pnpm run release                         # patch 递增，如 0.3.21 -> 0.3.22
pnpm run release -- minor                # minor 递增，如 0.3.21 -> 0.4.0
pnpm run release -- major                # major 递增，如 0.3.21 -> 1.0.0
pnpm run release -- 0.3.21 -m "说明"     # 指定版本号与提交信息
pnpm run release -- --dry-run            # 仅预览，不修改文件或推送
```

推送到 `main` 分支后：
- 本地 `release` 脚本会立即把最新提交同步写入本仓库自己的 `dsh-index` 分支 `index.json`。
- GitHub Actions 会自动执行类型检查、构建与测试、创建 `vX.Y.Z` 标签与 GitHub Release，并刷新本仓库的 `dsh-index` 分支索引。

## 仓库与反馈

本分支的问题请提交到 [melo7up/dsh-token-usage-stats Issues](https://github.com/melo7up/dsh-token-usage-stats/issues)。
