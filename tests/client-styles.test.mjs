import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const bundle = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

function loadClient(document, modules = {}) {
  let entry
  runInNewContext(bundle, {
    window: { __ModuleLoader__: { load(loaded) { entry = loaded } } },
    document,
  })
  assert.equal(entry.id, 'dsh-token-usage-stats')
  return entry.factory(spec => modules[spec] ?? {})
}

test('client factory does not install styles before plugin activation', () => {
  const client = loadClient({ querySelector() { assert.fail('the factory must not inspect styles') } })
  assert.equal(typeof client.apply, 'function')
})

test('activating the client replaces stale plugin CSS and disposes its own stylesheet', () => {
  const fresh = { dataset: {}, textContent: '', remove() { installed = undefined } }
  const stale = { textContent: '.old_dialog{width:380px}', replaceWith(next) { installed = next } }
  let installed = stale
  let dispose
  const client = loadClient({
    querySelector(selector) {
      assert.equal(selector, 'style[data-plugin-css="dsh-token-usage-stats/client.js"]')
      return installed
    },
    createElement(tag) { assert.equal(tag, 'style'); return fresh },
  })
  client.apply({
    effect(run, name) { if (name === 'ui-token-usage-stats: stylesheet') dispose = run() },
    slots: { inject() {} },
  })
  assert.equal(installed, fresh)
  assert.equal(fresh.dataset.pluginCss, 'dsh-token-usage-stats/client.js')
  assert.match(fresh.textContent, /\.[\w]+_dialog\[role=dialog\]\{width:min\(1080px,100%\)\}/)
  dispose()
  assert.equal(installed, undefined)
})
