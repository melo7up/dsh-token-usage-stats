/** `usageStats` namespace dictionaries. */
/** Dictionary namespace owned by this plugin. */
export declare const NS = "usageStats";
/** Simplified Chinese dictionary (the key-set source of truth). */
export declare const zh: {
    readonly label: "用量统计";
    readonly open: "打开 Token 用量统计面板";
    readonly close: "关闭";
    readonly dialogTitle: "Token 用量统计";
    readonly checkGitHub: "检查 GitHub 更新";
    readonly checking: "正在检查 GitHub 标签…";
    readonly checkFailed: "没能完成 GitHub 检查。";
    readonly retryUpdateCheck: "重试";
    readonly current: "GitHub 没有更新的稳定版。";
    readonly available: "发现 v{version}。";
    readonly incompatible: "v{version} 要求 DSH {range}，当前 DSH 无法安装。";
    readonly updateUnsupported: "当前 DSH 不支持在这里安装 Git 更新。";
    readonly notAllowed: "当前连接没有插件更新权限。";
    readonly pinRequired: "更新前需要从 melo7up 仓库的完整提交安装，不能使用本地包、分支或标签作为安装来源。";
    readonly confirmNotice: "更新会短暂停用插件；安装失败时，DSH 会尝试恢复旧版。";
    readonly confirmUpdate: "确认更新";
    readonly applying: "正在更新到 v{version}…";
    readonly updated: "已更新到 v{version}。";
    readonly restart: "已安装 v{version}，重启 DSH 后生效。";
    readonly restored: "未能更新到 v{version}，DSH 已恢复旧版。";
    readonly restoreRestart: "未能更新到 v{version}，已重新安装旧版，重启 DSH 后生效。";
    readonly failed: "未能更新到 v{version}，请查看插件状态。";
    readonly restoreFailed: "未能更新到 v{version}，DSH 未能恢复旧版。";
    readonly sourceChanged: "当前版本或来源已改变，未执行更新。请重新检查。";
    readonly unknown: "未收到 v{version} 的更新结果，请查看插件状态。";
};
/** English dictionary, key-identical to the Chinese source of truth. */
export declare const en: Record<UsageStatsKey, string>;
/** Key domain of the `usageStats` namespace (zh is the source of truth). */
export type UsageStatsKey = keyof typeof zh;
//# sourceMappingURL=locales.d.ts.map