# AGENTS.md

## 日常验证

- 改动代码后运行 `pnpm run typecheck && pnpm run build && pnpm test`。
- 本插件由 DSH 直接从 GitHub 提交安装，构建产物 `lib/` 必须随源码一起提交。
- 除非用户明确要求，不要擅自执行 `git commit`、`git push` 或发版。

## 固定发版流程

当用户明确要求发布新版本（如“发版”“发布新版”“推上去更新插件”）时，必须在 `main` 分支执行：

```sh
pnpm run release -- -m "<提交说明>"
```

- 默认递增 `patch` 版本；按需传入 `minor`、`major` 或显式版本号（例如 `pnpm run release -- minor -m "..."`）。
- 发版前如需预览改动与目标版本号，可先运行 `pnpm run release -- --dry-run`。
- 该命令会自动递增 `package.json` 的 `version`、执行 `typecheck` / `build` / `test`、提交含 `lib/` 在内的改动并推送到 `origin main`，并同步更新本仓库自己的 `dsh-index` 分支。
- **禁止**不升版本号或未重新 `build` 就推送功能改动（否则 DSH 不会提示更新或会加载旧产物）。
- **禁止**运行 `npm publish` 或修改包名（保持 `dsh-token-usage-stats`）。

## 发版后提示

完成后提醒用户在 DSH **「插件 → 发现」** 中选择 `dsh-token-usage-stats`（索引源 `git+https://github.com/melo7up/dsh-token-usage-stats.git?ref=dsh-index`），点击刷新并更新。
