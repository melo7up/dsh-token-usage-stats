import { githubInstallSpec, PACKAGE_NAME } from '../update-channel.ts'

/** The subset of DSH's generated pluginManager Remote used by this optional action. */
export type Manager = {
  listBundles(options: { names: string[] }): Promise<Reply<readonly Bundle[]>>
  updateBundle(name: string, version: string, options: { spec: string }): Promise<Reply<UpdateResult>>
}
type Reply<T> = { ok: true; value: T } | { ok: false; error?: { code?: string } }
type Bundle = { name: string; installed: boolean; version?: string; source?: string; update?: string }
type Change = { application: string; error?: { code?: string } }
type UpdateResult = { step: string; result: Change; restore?: Change }

export type UpdateOffer = { installed: string; source: string; version: string; commit: string }
export type Receipt = {
  status: 'applying' | 'updated' | 'restart' | 'restored' | 'restoreRestart' | 'failed' | 'restoreFailed'
    | 'sourceChanged' | 'notAllowed' | 'updateUnsupported' | 'unknown'
  version: string
  code?: string
}

export async function pinnedSource(manager: Manager, version: string): Promise<string | undefined> {
  const answer = await manager.listBundles({ names: [PACKAGE_NAME] })
  if (!answer.ok) throw new Error('Cannot read plugin source')
  const bundle = answer.value.find(item => item.name === PACKAGE_NAME)
  const source = bundle?.source
  if (!bundle?.installed || bundle.version !== version || bundle.update !== 'git' || !source) return
  // Match our root package only. The host independently validates origin and rollback eligibility.
  const ownPin = /^(?:github:|(?:git\+)?https:\/\/github\.com\/|(?:git\+)?ssh:\/\/git@github\.com\/|git@github\.com:)melo7up\/dsh-token-usage-stats(?:\.git)?#[a-f0-9]{40}$/i
  return ownPin.test(source) ? source : undefined
}

/** Called only by the confirmation button; recheck the source before asking DSH to mutate anything. */
export async function applyUpdate(manager: Manager, offer: UpdateOffer): Promise<Receipt> {
  const { installed, source, version, commit } = offer
  try {
    if ((await pinnedSource(manager, installed)) !== source) return { status: 'sourceChanged', version }
    const reply = await manager.updateBundle(PACKAGE_NAME, version, { spec: githubInstallSpec(commit) })
    if (!reply.ok) {
      const status = reply.error?.code === 'remote-access/denied' ? 'notAllowed'
        : reply.error?.code === 'gateway/service-unavailable' ? 'updateUnsupported' : 'unknown'
      return { status, version }
    }
    const { step, result, restore } = reply.value
    if (step === 'install' && result.application === 'applied') return { status: 'updated', version }
    if (step === 'install' && result.application === 'restart-required') return { status: 'restart', version }
    const code = result.error?.code
    const status = !restore ? 'failed' : restore.application === 'applied' ? 'restored'
      : restore.application === 'restart-required' ? 'restoreRestart' : 'restoreFailed'
    return { status, version, ...(code ? { code } : {}) }
  } catch {
    return { status: 'unknown', version }
  }
}

function createReceiptStore() {
  let receipt: Receipt | null = null
  const listeners = new Set<() => void>()
  return {
    read: () => receipt,
    write(next: Receipt | null) {
      receipt = next
      for (const listener of listeners) listener()
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

const key = Symbol.for('melo7up.dsh-token-usage-stats.update-receipt')

/** The window retains the receipt while DSH unloads and reloads the package, not across page reloads. */
export function receiptStore() {
  const browser = window as Window & { [key]?: ReturnType<typeof createReceiptStore> }
  return browser[key] ??= createReceiptStore()
}
