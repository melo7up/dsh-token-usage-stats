export const PACKAGE_NAME = 'dsh-token-usage-stats'
export const GITHUB_REPOSITORY = 'melo7up/dsh-token-usage-stats'
export const UPDATE_CHECK_PATH = '/api/token-usage-stats/github-update'

export type GitHubCheck =
  | { status: 'current' }
  | { status: 'available'; version: string; commit: string }
  | { status: 'incompatible'; version: string; range: string }

export function githubInstallSpec(commit: string): string {
  if (!/^[0-9a-f]{40}$/i.test(commit)) throw new Error('Invalid Git commit')
  return `github:${GITHUB_REPOSITORY}#${commit}`
}
