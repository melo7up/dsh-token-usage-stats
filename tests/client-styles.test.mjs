import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const bundle = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

function loadClient(document, modules = {}) {
  let factory
  runInNewContext(bundle, {
    window: { __ModuleLoader__: { load(entry) { factory = entry.factory } } },
    document,
  })
  return factory(spec => modules[spec] ?? {})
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

test('the GitHub check is a detail action belonging only to the installed usage plugin', () => {
  const client = loadClient({}, { 'react/jsx-runtime': { jsx: (component, props) => ({ component, props }) } })
  const slots = new Map()
  const manager = { listBundles() {}, updateBundle() {} }
  const context = {
    get remote() { assert.fail('optional Cordis services must not use direct property access') },
    get(name) { return name === 'remote:pluginManager' ? manager : undefined },
    effect() {},
    slots: {
      inject(name, register) { slots.set(name, register) },
      register(options, component) { return { options, component } },
    },
  }
  client.apply(context)
  const { options, component } = slots.get('plugins.detail.actions')()
  assert.equal(options.id, 'token-usage-stats/github-update')
  assert.equal(component({ subject: { kind: 'item' } }), null)
  assert.equal(component({ subject: { kind: 'bundle', pkg: { name: 'another-plugin', installed: true, version: '0.3.18' } } }), null)
  assert.equal(component({ subject: { kind: 'bundle', pkg: { name: 'dsh-token-usage-stats', installed: false, version: '0.3.18' } } }), null)
  assert.equal(component({ subject: { kind: 'bundle', pkg: { name: 'dsh-token-usage-stats', installed: true, version: '0.3.18' } } }).props.manager, manager)
})
