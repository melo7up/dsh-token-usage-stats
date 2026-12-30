import { gt, valid } from 'semver'
import { GITHUB_REPOSITORY, PACKAGE_NAME, type GitHubCheck } from './update-channel.ts'

/** Read published stable tags, then verify the manifest at the immutable commit, not at the tag. */
export async function checkGitHubUpdate(
  installed: string,
  compatible: (manifest: object) => Promise<boolean>,
  request: typeof fetch = fetch,
): Promise<GitHubCheck> {
  if (valid(installed) !== installed) throw new Error('Invalid installed version')
  const signal = AbortSignal.timeout(10_000)
  const get = async (url: string) => {
    const answer = await request(url, { signal, redirect: 'error', headers: { accept: 'application/json' } })
    if (!answer.ok) throw new Error(`GitHub HTTP ${answer.status}`)
    return answer
  }
  const list = await get(`https://api.github.com/repos/${GITHUB_REPOSITORY}/tags?per_page=100`)
  if (/(?:^|[,;])\s*rel="next"/.test(list.headers.get('link') ?? '')) throw new Error('Tag list is incomplete')
  const tags: unknown = await list.json()
  if (!Array.isArray(tags)) throw new Error('Invalid GitHub tag list')
  let target: { version: string; commit: string } | undefined
  for (const tag of tags) {
    if (typeof tag?.name !== 'string' || !/^v\d+\.\d+\.\d+$/.test(tag.name)) continue
    const version = tag.name.slice(1)
    if (valid(version) !== version || !gt(version, installed) || (target && !gt(version, target.version))) continue
    const commit: unknown = tag.commit?.sha
    if (typeof commit !== 'string' || !/^[0-9a-f]{40}$/i.test(commit)) throw new Error('Invalid GitHub tag commit')
    target = { version, commit }
  }
  if (!target) return { status: 'current' }
  const manifest = await (await get(`https://raw.githubusercontent.com/${GITHUB_REPOSITORY}/${target.commit}/package.json`)).json()
  const range: unknown = manifest?.engines?.dsh
  const patch: unknown = manifest?.dsh?.bundle?.patch
  if (manifest?.name !== PACKAGE_NAME || manifest.version !== target.version
      || typeof patch !== 'string' || !patch || typeof range !== 'string' || !range.trim()) {
    throw new Error('GitHub tag does not identify the expected DSH bundle')
  }
  return await compatible(manifest) ? { status: 'available', ...target } : { status: 'incompatible', version: target.version, range }
}

/** Ask the installed host's compatibility evaluator; unavailable on hosts without that API. */
export async function acceptsRunningDsh(manifest: object): Promise<boolean> {
  const name: string = '@deepseek-ai/dsh-app-boot'
  const boot = await import(name) as { evaluatePluginCompatibility(manifest: object): object | undefined }
  return boot.evaluatePluginCompatibility(manifest) === undefined
}
