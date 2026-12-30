import assert from 'node:assert/strict'
import test from 'node:test'
import { checkGitHubUpdate } from '../src/github-update.ts'
import { applyUpdate, pinnedSource, receiptStore } from '../src/client/update-operation.ts'
import { GITHUB_REPOSITORY, PACKAGE_NAME, githubInstallSpec } from '../src/update-channel.ts'

const old = '0.3.18'
const sha = 'a'.repeat(40)
const source = githubInstallSpec('b'.repeat(40))
const tag = (name, commit = sha) => ({ name, commit: { sha: commit } })
const manifest = (version = '0.3.20', name = PACKAGE_NAME) => ({
  name, version, engines: { dsh: '^0.4.0-rc.1' }, dsh: { bundle: { patch: './cordis.patch.yml' } },
})

test('uses the highest stable tag from the fork and verifies the pinned manifest, not main or the tag URL', async () => {
  const requests = []
  const answer = await checkGitHubUpdate(old, async value => {
    assert.deepEqual(value, manifest())
    return true
  }, async (url, options) => {
    requests.push(url)
    assert.equal(options.redirect, 'error')
    assert.ok(options.signal)
    return Response.json(requests.length === 1 ? [tag('v0.3.19'), tag('v0.4.0-rc.1'), tag('v0.3.20')] : manifest())
  })
  assert.deepEqual(answer, { status: 'available', version: '0.3.20', commit: sha })
  assert.deepEqual(requests, [
    `https://api.github.com/repos/${GITHUB_REPOSITORY}/tags?per_page=100`,
    `https://raw.githubusercontent.com/${GITHUB_REPOSITORY}/${sha}/package.json`,
  ])
})

test('does not look up a manifest for an equal, older, or prerelease tag', async () => {
  let fetches = 0
  const answer = await checkGitHubUpdate(old, async () => assert.fail('must not read manifest'), async () => {
    fetches++
    return Response.json([tag('v0.3.18'), tag('v0.3.9'), tag('v0.3.19-beta.1')])
  })
  assert.deepEqual(answer, { status: 'current' })
  assert.equal(fetches, 1)
})

test('reports incompatible versions and refuses incomplete, wrong or unreachable releases', async () => {
  const request = body => async url => Response.json(url.includes('api.github.com') ? [tag('v0.3.20')] : body)
  assert.deepEqual(await checkGitHubUpdate(old, async () => false, request(manifest())), {
    status: 'incompatible', version: '0.3.20', range: '^0.4.0-rc.1',
  })
  await assert.rejects(checkGitHubUpdate(old, async () => true, request(manifest('0.3.19'))), /expected DSH bundle/)
  await assert.rejects(checkGitHubUpdate(old, async () => true, request(manifest('0.3.20', 'different'))), /expected DSH bundle/)
  await assert.rejects(checkGitHubUpdate(old, async () => true, async () => Response.json([tag('v0.3.20', 'main')])), /Invalid GitHub tag commit/)
  await assert.rejects(checkGitHubUpdate(old, async () => true, async () => Response.json([], { headers: {
    link: '<https://api.github.com/next>; rel="next"',
  } })), /incomplete/)
  await assert.rejects(checkGitHubUpdate(old, async () => true, async () => new Response(null, { status: 403 })), /HTTP 403/)
})

function managerFor(bundle, answer) {
  const writes = []
  const manager = {
    async listBundles(query) {
      assert.deepEqual(query, { names: [PACKAGE_NAME] })
      return { ok: true, value: [bundle] }
    },
    async updateBundle(...args) {
      writes.push(args)
      return answer
    },
  }
  return { manager, writes }
}

const bundle = { name: PACKAGE_NAME, installed: true, version: old, source, update: 'git' }
const offer = { installed: old, source, version: '0.3.20', commit: sha }

test('confirmation refuses local, floating, foreign and changed Git sources without updating', async () => {
  for (const rejected of [
    { source: 'file:/local.tgz' },
    { source: `github:${GITHUB_REPOSITORY}#v${old}` },
    { source: `github:jkStars/${PACKAGE_NAME}#${sha}` },
    { source: githubInstallSpec(sha) },
    { version: '0.3.17' },
    { update: undefined },
  ]) {
    const { manager, writes } = managerFor({ ...bundle, ...rejected })
    assert.equal((await applyUpdate(manager, offer)).status, 'sourceChanged')
    assert.deepEqual(writes, [])
  }
})

test('confirmation passes only the verified commit to DSH and distinguishes restore and failure', async () => {
  for (const [receipt, result, restore] of [
    ['updated', { application: 'applied' }],
    ['restart', { application: 'restart-required' }],
    ['failed', { application: 'failed' }],
    ['restored', { application: 'failed' }, { application: 'applied' }],
    ['restoreRestart', { application: 'failed' }, { application: 'restart-required' }],
    ['restoreFailed', { application: 'failed' }, { application: 'failed' }],
  ]) {
    const { manager, writes } = managerFor(bundle, { ok: true, value: { step: 'install', result, restore } })
    assert.equal(await pinnedSource(manager, old), source)
    assert.deepEqual(writes, [])
    assert.equal((await applyUpdate(manager, offer)).status, receipt)
    assert.deepEqual(writes, [[PACKAGE_NAME, offer.version, { spec: githubInstallSpec(sha) }]])
  }
})

test('the host can still deny permission at confirmation time', async () => {
  const { manager } = managerFor(bundle, { ok: false, error: { code: 'remote-access/denied' } })
  assert.equal((await applyUpdate(manager, offer)).status, 'notAllowed')
})

test('the window retains the native outcome when a replacement client module loads', async () => {
  globalThis.window = {}
  try {
    const oldModule = receiptStore()
    const pending = { status: 'applying', version: offer.version }
    oldModule.write(pending)
    const freshModule = (await import('../src/client/update-operation.ts?replacement')).receiptStore()
    assert.equal(freshModule.read(), pending)
    let notifications = 0
    const unsubscribe = freshModule.subscribe(() => { notifications++ })
    oldModule.write({ status: 'restored', version: offer.version })
    assert.equal(notifications, 1)
    assert.equal(freshModule.read()?.status, 'restored')
    unsubscribe()
    oldModule.write(null)
    assert.equal(notifications, 1)
  } finally {
    delete globalThis.window
  }
})
