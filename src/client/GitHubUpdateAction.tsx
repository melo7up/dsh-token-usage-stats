import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { GITHUB_REPOSITORY, PACKAGE_NAME, UPDATE_CHECK_PATH, type GitHubCheck } from '../update-channel.ts'
import { NS } from './locales.ts'
import css from './TokenUsageStatsAction.module.css'
import { applyUpdate, pinnedSource, receiptStore, type Manager } from './update-operation.ts'

// This slot is optional on older DSH versions. Keep its narrow runtime contract at the adapter.
type Props = PropsLocale<typeof NS> & {
  subject: { kind: 'bundle'; pkg: { name: string; installed: boolean; version?: string } } | { kind: 'row' | 'item' }
  useRemoteAccess?: (endpoint: 'pluginManager/listBundles' | 'pluginManager/updateBundle') => boolean
}
type DetailSlots = {
  inject(name: 'plugins.detail.actions', register: () => unknown): unknown
  register(options: { name: 'plugins.detail.actions'; id: string; locale: typeof NS }, component: (props: Props) => React.ReactNode): unknown
}
type PluginNavigation = { openBundle(name: string): void }
type Check = { status: 'checking' | 'checkFailed' } | (GitHubCheck & { source?: string })

export function registerGitHubUpdateAction(ctx: Context): void {
  const slots = ctx.slots as unknown as DetailSlots
  slots.inject('plugins.detail.actions', () => slots.register({ name: 'plugins.detail.actions', id: 'token-usage-stats/github-update', locale: NS }, props => {
    const { subject } = props
    if (subject.kind !== 'bundle' || subject.pkg.name !== PACKAGE_NAME || !subject.pkg.installed || !subject.pkg.version) return null
    // Cordis get() is the optional lookup. Reading ctx.remote or the namespace getter
    // directly would require inject and may throw before the contribution renders.
    const manager = ctx.get('remote:pluginManager') as Manager | undefined
    const navigation = ctx.get('pluginNavigation') as PluginNavigation | undefined
    return <GitHubUpdateAction key={subject.pkg.version} installed={subject.pkg.version} manager={manager}
      navigation={navigation} {...props} />
  }))
}

function GitHubUpdateAction({ installed, manager, navigation, useRemoteAccess = () => false, t }: Props & {
  installed: string
  manager: Manager | undefined
  navigation: PluginNavigation | undefined
}) {
  const mayRead = useRemoteAccess('pluginManager/listBundles')
  const mayUpdate = useRemoteAccess('pluginManager/updateBundle')
  const supported = typeof manager?.listBundles === 'function' && typeof manager?.updateBundle === 'function'
  const store = receiptStore()
  const receipt = useSyncExternalStore(store.subscribe, store.read)
  const applying = receipt?.status === 'applying'
  const [check, setCheck] = useState<Check>({ status: 'checking' })
  const request = useRef<AbortController | undefined>(undefined)
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  useEffect(() => () => { request.current?.abort() }, [])

  function startCheck() {
    if (store.read()?.status === 'applying') return
    store.write(null)
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setCheck({ status: 'checking' })
    if (!dialog.current?.open) dialog.current?.showModal()
    void (async () => {
      try {
        const url = `${UPDATE_CHECK_PATH}?${new URLSearchParams({ installed })}`
        const answer = await fetch(url, { signal: controller.signal, cache: 'no-store' })
        if (!answer.ok) throw new Error('GitHub update check failed')
        const report: GitHubCheck = await answer.json()
        const source = report.status === 'available' && mayRead && mayUpdate && supported
          ? await pinnedSource(manager, installed) : undefined
        if (!controller.signal.aborted) setCheck(source ? { ...report, source } : report)
      } catch {
        if (!controller.signal.aborted) setCheck({ status: 'checkFailed' })
      }
    })()
  }

  function confirm() {
    if (store.read()?.status === 'applying' || !mayRead || !mayUpdate || !supported || check.status !== 'available' || !check.source) return
    const { version, commit, source } = check
    store.write({ status: 'applying', version })
    void applyUpdate(manager, { installed, source, version, commit }).then(result => {
      store.write(result)
      // The real inventory may have dropped this selection while the old package was unmounted.
      if (result.status === 'updated' || result.status === 'restored' || result.status === 'restart' || result.status === 'restoreRestart') {
        navigation?.openBundle(PACKAGE_NAME)
      }
    })
  }

  const updateMessage = receipt ? t(receipt.status, { version: receipt.version }) : undefined
  const canConfirm = receipt === null && check.status === 'available' && check.source && mayRead && mayUpdate && supported
  return (
    <>
      <button type="button" className={css.updateButton} aria-haspopup="dialog" onClick={startCheck} disabled={applying}>
        {applying ? t('applying', { version: receipt.version }) : t('checkGitHub')}
      </button>
      {receipt && !applying && <span className={css.updateReceipt} role="status">{updateMessage}</span>}
      <dialog ref={dialog} className={css.updateDialog} aria-labelledby={title} onClose={() => request.current?.abort()}>
        <h3 id={title}>{t('checkGitHub')}</h3>
        <p>{GITHUB_REPOSITORY} · v{installed}</p>
        <div role="status">
          {receipt ? <>{updateMessage}{receipt.code ? <> ({receipt.code})</> : null}</> :
            check.status === 'incompatible' ? t('incompatible', { version: check.version, range: check.range }) :
              check.status === 'available' ? <>
                <p>{t('available', { version: check.version })}</p>
                <p><code>{check.commit}</code></p>
                <p>{t(!supported ? 'updateUnsupported' :
                  !mayRead || !mayUpdate ? 'notAllowed' : check.source ? 'confirmNotice' : 'pinRequired')}</p>
              </> : t(check.status)}
        </div>
        <div className={css.updateActions}>
          <button type="button" className={css.updateButton} onClick={() => dialog.current?.close()} autoFocus>{t('close')}</button>
          {receipt === null && check.status === 'checkFailed'
            && <button type="button" className={css.updateButton} onClick={startCheck}>{t('retryUpdateCheck')}</button>}
          {canConfirm && <button type="button" className={`${css.updateButton} ${css.updatePrimary}`} onClick={confirm}>{t('confirmUpdate')}</button>}
        </div>
      </dialog>
    </>
  )
}
