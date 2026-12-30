/** `usageStats` namespace dictionaries. */

/** Dictionary namespace owned by this plugin. */
export const NS = 'usageStats'

/** Simplified Chinese dictionary (the key-set source of truth). */
export const zh = {
  label: '用量统计',
  open: '打开 Token 用量统计面板',
  close: '关闭',
  dialogTitle: 'Token 用量统计',
  checkGitHub: '检查 GitHub 更新',
  checking: '正在检查 GitHub 标签…',
  checkFailed: '没能完成 GitHub 检查。',
  retryUpdateCheck: '重试',
  current: 'GitHub 没有更新的稳定版。',
  available: '发现 v{version}。',
  incompatible: 'v{version} 要求 DSH {range}，当前 DSH 无法安装。',
  updateUnsupported: '当前 DSH 不支持在这里安装 Git 更新。',
  notAllowed: '当前连接没有插件更新权限。',
  pinRequired: '更新前需要从 melo7up 仓库的完整提交安装，不能使用本地包、分支或标签作为安装来源。',
  confirmNotice: '更新会短暂停用插件；安装失败时，DSH 会尝试恢复旧版。',
  confirmUpdate: '确认更新',
  applying: '正在更新到 v{version}…',
  updated: '已更新到 v{version}。',
  restart: '已安装 v{version}，重启 DSH 后生效。',
  restored: '未能更新到 v{version}，DSH 已恢复旧版。',
  restoreRestart: '未能更新到 v{version}，已重新安装旧版，重启 DSH 后生效。',
  failed: '未能更新到 v{version}，请查看插件状态。',
  restoreFailed: '未能更新到 v{version}，DSH 未能恢复旧版。',
  sourceChanged: '当前版本或来源已改变，未执行更新。请重新检查。',
  unknown: '未收到 v{version} 的更新结果，请查看插件状态。',
} as const

/** English dictionary, key-identical to the Chinese source of truth. */
export const en: Record<UsageStatsKey, string> = {
  label: 'Usage',
  open: 'Open token usage dashboard',
  close: 'Close',
  dialogTitle: 'Token usage',
  checkGitHub: 'Check GitHub updates',
  checking: 'Checking GitHub tags…',
  checkFailed: 'Could not check GitHub.',
  retryUpdateCheck: 'Retry',
  current: 'There is no newer stable version on GitHub.',
  available: 'v{version} is available.',
  incompatible: 'v{version} requires DSH {range} and cannot install on this DSH version.',
  updateUnsupported: 'This DSH version does not support installing Git updates here.',
  notAllowed: 'This connection does not have permission to update plugins.',
  pinRequired: 'Install from a full commit of the melo7up repository, not from a local package, branch, or tag, to enable updates.',
  confirmNotice: 'The plugin will briefly stop. DSH will try to restore the previous version if installation fails.',
  confirmUpdate: 'Confirm update',
  applying: 'Updating to v{version}…',
  updated: 'Updated to v{version}.',
  restart: 'Installed v{version}. Restart DSH to apply it.',
  restored: 'Could not update to v{version}. DSH restored the previous version.',
  restoreRestart: 'Could not update to v{version}. DSH reinstalled the previous version; restart to apply it.',
  failed: 'Could not update to v{version}. Check the plugin status.',
  restoreFailed: 'Could not update to v{version}. DSH could not restore the previous version.',
  sourceChanged: 'The installed version or source changed. Nothing was updated. Check again.',
  unknown: 'The result of updating to v{version} is unknown. Check the plugin status.',
}

/** Key domain of the `usageStats` namespace (zh is the source of truth). */
export type UsageStatsKey = keyof typeof zh
