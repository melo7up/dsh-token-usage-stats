import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { TokenUsageStats } from '../lib/index.js'

const mondayPeak = Date.UTC(2026, 11, 14, 2) // Monday 10:00 in Beijing
const input = { inputTokens: 1_000_000, outputTokens: 0 }

function snapshotWith(t, pricing, rows) {
  const home = mkdtempSync(path.join(os.tmpdir(), 'token-usage-currency-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  t.mock.method(os, 'homedir', () => home)
  const sessions = new Map()
  for (const [id, model, time = mondayPeak, usage = input] of rows) {
    if (!sessions.has(id)) sessions.set(id, { id, events: [] })
    const events = sessions.get(id).events
    events.push({ type: 'request/context', time, data: { provider: 'fixture', model } })
    events.push({ type: 'assistant/message', time, data: { turn: 1, step: events.length, usage } })
  }
  const stats = new TokenUsageStats({
    reflect: { provide() {} },
    sessions: { list: () => [...sessions.values()], get: id => sessions.get(id) },
    inject() {},
    on() {},
  }, {
    currency: 'USD', // Legacy display label must never price a model.
    peakSchedule: { weekendOffpeak: true, intervals: [{ start: '09:00', end: '12:00' }] },
    pricing,
  })
  return stats.snapshot({ granularity: 'day' })
}

test('overview, model table, timeline and session ranks never add or compare different currencies', t => {
  const snapshot = snapshotWith(t, {
    'deepseek-flash': { currency: 'CNY', uncachedInputPerMillion: 80 },
    'gpt-6.2-sol': { currency: 'USD', uncachedInputPerMillion: 12 },
  }, [
    ['cny', 'deepseek-flash'],
    ['mixed', 'deepseek-flash', mondayPeak, { ...input, inputTokens: 200_000 }],
    ['mixed', 'gpt-6.2-sol'],
    ['usd', 'gpt-6.2-sol', mondayPeak, { ...input, inputTokens: 500_000 }],
  ])
  assert.equal(snapshot.totals.cost, undefined, 'no cross-currency scalar (previously 114)')
  assert.deepEqual(snapshot.totals.costByCurrency, { CNY: 96, USD: 18 })
  assert.equal(snapshot.totals.requestCount, 4)
  assert.equal(snapshot.totals.totalTokens, 2_700_000)
  assert.deepEqual(snapshot.totals.unpricedUsageCount, 0)
  const models = Object.fromEntries(snapshot.models.map(row => [row.model, row.totals.costByCurrency]))
  assert.deepEqual(models, { 'deepseek-flash': { CNY: 96 }, 'gpt-6.2-sol': { USD: 18 } })
  assert.deepEqual(snapshot.series[0].totals.costByCurrency, { CNY: 96, USD: 18 })
  assert.deepEqual(snapshot.series[0].models, [
    { model: 'deepseek-flash', currency: 'CNY', cost: 96 },
    { model: 'gpt-6.2-sol', currency: 'USD', cost: 18 },
  ])
  assert.deepEqual(snapshot.topSessionsByCurrency.CNY.map(row => row.id), ['cny', 'mixed'])
  assert.deepEqual(snapshot.topSessionsByCurrency.USD.map(row => row.id), ['mixed', 'usd'])
  assert.deepEqual(snapshot.topSessionsByCurrency.USD[0].totals.costByCurrency, { CNY: 16, USD: 12 })
})

test('pending and missing pricing retain tokens but never fall back to the old global currency', t => {
  const snapshot = snapshotWith(t, {
    'MiniMax-M4': { uncachedInputPerMillion: 5 },
    'deepseek-flash': { currency: 'CNY' },
    'gpt-6.2-sol': { currency: 'USD', uncachedInputPerMillion: 0 },
  }, [['pending', 'MiniMax-M4'], ['missing', 'deepseek-v4-pro'], ['empty', 'deepseek-flash'], ['free', 'gpt-6.2-sol']])
  assert.equal(snapshot.totals.totalTokens, 4_000_000)
  assert.equal(snapshot.totals.requestCount, 4)
  assert.deepEqual(snapshot.totals.costByCurrency, { USD: 0 })
  assert.equal(snapshot.totals.unpricedUsageCount, 3)
  const pending = snapshot.models.find(row => row.model === 'MiniMax-M4').totals
  assert.deepEqual(pending.costByCurrency, {})
  assert.equal(pending.unpricedUsageCount, 1)
  assert.deepEqual(snapshot.topSessionsByCurrency, { CNY: [], USD: [] })
})

test('tiered historical aliases keep the model currency and price by Beijing time', t => {
  const snapshot = snapshotWith(t, {
    'deepseek-flash': { currency: 'CNY', peak: { uncachedInputPerMillion: 2 }, offpeak: { uncachedInputPerMillion: 1 } },
  }, [
    ['peak', 'deepseek-v4-flash'],
    ['before-peak', 'deepseek-v4-flash', Date.UTC(2026, 11, 14, 0, 59)],
    ['at-peak-end', 'deepseek-chat', Date.UTC(2026, 11, 14, 4)],
    ['weekend', 'deepseek-flash', Date.UTC(2026, 11, 13, 2)],
  ])
  assert.deepEqual(snapshot.totals.costByCurrency, { CNY: 5 })
  assert.equal(snapshot.totals.requestCount, 4)
})

test('USD pricing applies the correct rate to each of the four token buckets', t => {
  const { totals } = snapshotWith(t, {
    'gpt-6.2-sol': {
      currency: 'USD', uncachedInputPerMillion: 2, cacheReadPerMillion: 0.1,
      cacheWritePerMillion: 2.5, outputPerMillion: 10,
    },
  }, [['fixture', 'gpt-6.2-sol', mondayPeak, {
    inputTokens: 200_000, cacheReadTokens: 300_000, cacheWriteTokens: 400_000, outputTokens: 100_000,
  }]])
  assert.equal(totals.totalTokens, 1_000_000)
  assert.ok(Math.abs(totals.costByCurrency.USD - 2.43) < 1e-10)
})

test('legacy config loads without writes; only an explicit save persists model currencies', async (t) => {
  const parent = await realpath(os.tmpdir())
  const home = await mkdtemp(path.join(parent, 'token-usage-stats-test-'))
  t.after(async () => {
    assert.equal(await realpath(home), home)
    await rm(home, { recursive: true })
  })
  t.mock.method(os, 'homedir', () => home)
  const directory = path.join(home, '.dsh')
  const file = path.join(directory, 'token-usage-pricing.json')
  await mkdir(directory)
  const legacy = {
    currency: 'USD',
    peakSchedule: { weekendOffpeak: false, intervals: [{ start: '08:30', end: '11:45' }] },
    pricing: {
      'deepseek-flash': { peak: { uncachedInputPerMillion: 2.25 } },
      'gpt-6.2-sol': { uncachedInputPerMillion: 2, cacheWritePerMillion: 2.5 },
    },
  }
  const original = JSON.stringify(legacy)
  await writeFile(file, original)
  const mount = () => new TokenUsageStats({
    reflect: { provide() {} },
    sessions: { list: () => [] },
    inject() {},
    on() {},
  }, { pricing: { 'deepseek-flash': { currency: 'CNY', offpeak: { uncachedInputPerMillion: 1 } } } })
  const stats = mount()
  const settings = stats.getPricingConfig()
  assert.deepEqual(settings.peakSchedule, legacy.peakSchedule)
  assert.deepEqual(settings.pricing, legacy.pricing, 'persisted rules do not inherit built-in currencies')
  assert.equal(Object.hasOwn(settings, 'currency'), false)
  assert.equal(await readFile(file, 'utf8'), original)
  assert.throws(() => stats.updatePricingConfig(legacy), /刷新页面/)
  assert.throws(() => stats.updatePricingConfig({ pricing: { 'gpt-6.2-sol': { currency: 'EUR' } } }), /CNY or USD/)
  assert.equal(await readFile(file, 'utf8'), original)

  const updated = {
    ...settings,
    pricing: { ...settings.pricing, 'gpt-6.2-sol': { ...settings.pricing['gpt-6.2-sol'], currency: 'USD' } },
  }
  stats.updatePricingConfig(updated)
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), updated)
  assert.deepEqual(mount().getPricingConfig(), updated)
})
