import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { TokenUsageStats } from '../lib/index.js'

function createMockContext({ sessions = [] } = {}) {
  const listeners = new Map()
  const routes = new Map()
  const ctx = {
    reflect: { provide() {} },
    sessions: { list: () => sessions, get: id => sessions.find(s => s.id === id) },
    logger: { warn() {} },
    inject(deps, cb) {
      if (Array.isArray(deps) && deps.includes('webServer')) {
        cb({
          effect(fn) {
            return fn()
          },
          webServer: {
            register(route) {
              routes.set(route.path, route.handler)
              return () => routes.delete(route.path)
            },
          },
        })
      }
    },
    on(event, handler, opts) {
      if (!listeners.has(event)) listeners.set(event, [])
      listeners.get(event).push({ handler, opts })
      return () => {}
    },
  }
  return { ctx, listeners, routes }
}

test('assistant/attempt folds positive billed usage while ignoring 0-token transport errors', async (t) => {
  const parent = await realpath(os.tmpdir())
  const home = await mkdtemp(path.join(parent, 'token-usage-attempt-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  t.mock.method(os, 'homedir', () => home)

  const session = {
    id: 'session-attempt-1',
    events: [
      {
        seq: 0,
        time: 1_797_218_000_000,
        type: 'request/context',
        data: { provider: 'openai', model: 'gpt-6.2-sol' },
      },
      {
        seq: 10,
        time: 1_797_218_001_000,
        type: 'assistant/attempt',
        data: {
          turn: 1,
          step: 1,
          stream: [
            { type: 'chunk', time: 1_797_218_001_000, chunk: { type: 'usage', usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 } } },
            { type: 'chunk', time: 1_797_218_001_001, chunk: { type: 'finish', reason: { kind: 'error', failure: { message: 'socket closed', code: 'TRANSPORT' } } } },
          ],
        },
      },
      {
        seq: 11,
        time: 1_797_218_002_000,
        type: 'assistant/attempt',
        data: {
          turn: 1,
          step: 1,
          stream: [
            { type: 'chunk', time: 1_797_218_002_000, chunk: { type: 'usage', usage: { inputTokens: 3, cacheReadTokens: 1000, cacheWriteTokens: 500, outputTokens: 40, totalTokens: 1543 } } },
            { type: 'chunk', time: 1_797_218_002_001, chunk: { type: 'finish', reason: { kind: 'error', failure: { message: 'stream interrupted', code: 'TRANSPORT' } } } },
          ],
        },
      },
      {
        seq: 12,
        time: 1_797_218_003_000,
        type: 'assistant/message',
        data: {
          turn: 1,
          step: 1,
          message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] },
          stream: [],
          usage: { inputTokens: 3, cacheReadTokens: 1500, cacheWriteTokens: 100, outputTokens: 60, totalTokens: 1663 },
        },
      },
    ],
  }

  const { ctx } = createMockContext({ sessions: [session] })
  const stats = new TokenUsageStats(ctx)
  const { totals } = stats.snapshot()
  assert.equal(totals.requestCount, 2)
  assert.equal(totals.uncachedInputTokens, 6)
  assert.equal(totals.cacheReadTokens, 2500)
  assert.equal(totals.cacheWriteTokens, 600)
  assert.equal(totals.outputTokens, 100)
  assert.equal(totals.totalTokens, 3206)
})

test('llm/stream intercepts auxiliary calls, persists idempotently, and never breaks stream on write failure', async (t) => {
  const parent = await realpath(os.tmpdir())
  const home = await mkdtemp(path.join(parent, 'token-usage-aux-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  t.mock.method(os, 'homedir', () => home)

  const { ctx, listeners } = createMockContext()
  const stats = new TokenUsageStats(ctx)
  const streamHooks = listeners.get('llm/stream') ?? []
  assert.equal(streamHooks.length, 1)
  assert.equal(streamHooks[0].opts?.global, true)
  const hook = streamHooks[0].handler

  async function runStream(options, chunks) {
    const out = []
    const iterable = hook(options, async function* () {
      for (const c of chunks) yield c
    })
    for await (const c of iterable) out.push(c)
    return out
  }

  // 1. session-title normal finish
  const titleChunks = [
    { type: 'text-delta', index: 0, text: 'Title' },
    { type: 'usage', usage: { inputTokens: 120, outputTokens: 15, totalTokens: 135 } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
  const yieldedTitle = await runStream(
    { provider: 'openai', model: 'gpt-6.2-sol', purpose: 'session-title', sessionId: 'sess-1', messages: [] },
    titleChunks,
  )
  assert.deepEqual(yieldedTitle, titleChunks)

  // 2. timeline-report with positive usage + error finish IS recorded
  await runStream(
    { provider: 'openai', model: 'gpt-6.2-sol', purpose: 'timeline-report', sessionId: 'sess-1', messages: [] },
    [
      { type: 'usage', usage: { inputTokens: 200, cacheReadTokens: 1000, cacheWriteTokens: 300, outputTokens: 50, totalTokens: 1550 } },
      { type: 'finish', reason: { kind: 'error', failure: { message: 'timeout', code: 'TIMEOUT' } } },
    ],
  )

  // 3. timeline-report with 0-token usage + error finish is NOT recorded
  await runStream(
    { provider: 'openai', model: 'gpt-6.2-sol', purpose: 'timeline-report', sessionId: 'sess-1', messages: [] },
    [
      { type: 'usage', usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 } },
      { type: 'finish', reason: { kind: 'error', failure: { message: 'socket closed', code: 'TRANSPORT' } } },
    ],
  )

  // 4. purpose === undefined and purpose === 'compaction' pass through untouched
  await runStream(
    { provider: 'openai', model: 'gpt-6.2-sol', sessionId: 'sess-1', messages: [] },
    [
      { type: 'usage', usage: { inputTokens: 999, outputTokens: 99, totalTokens: 1098 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ],
  )
  await runStream(
    { provider: 'openai', model: 'gpt-6.2-sol', purpose: 'compaction', sessionId: 'sess-1', messages: [] },
    [
      { type: 'usage', usage: { inputTokens: 888, outputTokens: 88, totalTokens: 976 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ],
  )

  const snap1 = stats.snapshot()
  assert.equal(snap1.totals.requestCount, 2)
  assert.equal(snap1.totals.uncachedInputTokens, 320)
  assert.equal(snap1.totals.cacheReadTokens, 1000)
  assert.equal(snap1.totals.cacheWriteTokens, 300)
  assert.equal(snap1.totals.outputTokens, 65)
  assert.equal(snap1.totals.totalTokens, 1685)

  const auxFile = path.join(home, '.dsh', 'token-usage-auxiliary.jsonl')
  const lines = (await readFile(auxFile, 'utf8')).trim().split('\n')
  assert.equal(lines.length, 2)

  // 5. Remounting loads persisted records and _rehydrate does not double-count
  const { ctx: ctx2 } = createMockContext()
  const stats2 = new TokenUsageStats(ctx2)
  assert.equal(stats2.snapshot().totals.requestCount, 2)
  assert.equal(stats2.snapshot().totals.totalTokens, 1685)
  await stats2._rehydrate()
  assert.equal(stats2.snapshot().totals.requestCount, 2)
  assert.equal(stats2.snapshot().totals.totalTokens, 1685)

  // 6. Write failure (target path is a directory) never breaks stream passthrough
  const badHome = await mkdtemp(path.join(parent, 'token-usage-aux-bad-'))
  t.after(() => rm(badHome, { recursive: true, force: true }))
  await mkdir(path.join(badHome, '.dsh', 'token-usage-auxiliary.jsonl'), { recursive: true })
  t.mock.method(os, 'homedir', () => badHome)

  const { ctx: ctx3, listeners: listeners3 } = createMockContext()
  new TokenUsageStats(ctx3)
  const hook3 = listeners3.get('llm/stream')[0].handler
  const yieldedBad = []
  for await (const c of hook3(
    { provider: 'openai', model: 'gpt-6.2-sol', purpose: 'session-title', sessionId: 'sess-bad', messages: [] },
    async function* () {
      for (const c of titleChunks) yield c
    },
  )) {
    yieldedBad.push(c)
  }
  assert.deepEqual(yieldedBad, titleChunks)
})

test('dashboard renders cacheWriteTokens in breakdown, tooltip, and both 9-column tables', async () => {
  const { ctx, routes } = createMockContext()
  new TokenUsageStats(ctx)
  const pageHandler = routes.get('/token-usage-stats')
  assert.equal(typeof pageHandler, 'function')

  let html = ''
  await pageHandler(
    { method: 'GET', url: '/token-usage-stats' },
    {
      writeHead() {},
      end(body) {
        html = String(body)
      },
    },
  )

  assert.match(html, /输入（缓存写入）/)
  assert.equal((html.match(/<th scope="col">缓存写入<\/th>/g) ?? []).length, 2)
  assert.equal((html.match(/colspan="9"/g) ?? []).length, 2)
  assert.equal(html.includes('colspan="8"'), false)

  const scriptMatch = html.match(/<script>([\s\S]*)<\/script>/)
  assert.ok(scriptMatch, 'dashboard must contain inline script')
  const script = scriptMatch[1]

  const elements = new Map()
  const makeEl = id => {
    const el = {
      id,
      innerHTML: '',
      textContent: '',
      value: id === 'range' ? 'today' : id === 'granularity' ? 'hour' : id === 'rankingCurrency' ? 'USD' : '',
      hidden: false,
      disabled: false,
      style: {},
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener() {},
      setAttribute() {},
      getAttribute() { return 'series' },
      querySelector() { return makeEl(`${id}:child`) },
      querySelectorAll() { return [] },
      focus() {},
    }
    elements.set(id, el)
    return el
  }

  const snapshot = {
    totals: {
      requestCount: 352,
      uncachedInputTokens: 1056,
      cacheReadTokens: 33_096_568,
      cacheWriteTokens: 2_648_091,
      outputTokens: 136_965,
      totalTokens: 35_882_680,
      costByCurrency: { USD: 11.3016 },
      unpricedUsageCount: 0,
    },
    models: [
      {
        provider: 'openai',
        model: 'gpt-6.2-sol',
        totals: {
          requestCount: 352,
          uncachedInputTokens: 1056,
          cacheReadTokens: 33_096_568,
          cacheWriteTokens: 2_648_091,
          outputTokens: 136_965,
          totalTokens: 35_882_680,
          costByCurrency: { USD: 11.3016 },
          unpricedUsageCount: 0,
        },
      },
    ],
    series: [
      {
        startTime: Date.UTC(2026, 11, 14, 1),
        endTime: Date.UTC(2026, 11, 14, 2),
        totals: {
          requestCount: 352,
          uncachedInputTokens: 1056,
          cacheReadTokens: 33_096_568,
          cacheWriteTokens: 2_648_091,
          outputTokens: 136_965,
          totalTokens: 35_882_680,
          costByCurrency: { USD: 11.3016 },
          unpricedUsageCount: 0,
        },
        models: [{ model: 'gpt-6.2-sol', currency: 'USD', cost: 11.3016 }],
      },
    ],
    topSessionsByCurrency: {
      CNY: [],
      USD: [
        {
          id: 'session-cdf056b5-3a5c-4a7c-bc3e-14028c45f895',
          title: '用量统计插件',
          lastTime: Date.UTC(2026, 11, 14, 2, 11),
          totals: {
            requestCount: 104,
            uncachedInputTokens: 312,
            cacheReadTokens: 12_410_056,
            cacheWriteTokens: 2_648_091,
            outputTokens: 50_526,
            totalTokens: 15_108_985,
            costByCurrency: { USD: 4.57 },
            unpricedUsageCount: 0,
          },
        },
      ],
    },
  }

  let fetchDone
  const fetchPromise = new Promise(resolve => { fetchDone = resolve })
  const doc = {
    body: { classList: { add() {} } },
    getElementById(id) {
      return elements.get(id) ?? makeEl(id)
    },
    querySelectorAll(sel) {
      if (sel === '.chart-tabs [role="tab"]') {
        const t1 = makeEl('tabTokens')
        t1.getAttribute = () => 'series'
        return [t1]
      }
      return []
    },
    querySelector() { return null },
  }

  runInNewContext(script, {
    window: { self: 1, top: 1 },
    document: doc,
    URLSearchParams,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Map,
    console,
    setInterval() { return 1 },
    setTimeout,
    clearTimeout,
    fetch: async () => {
      queueMicrotask(fetchDone)
      return { ok: true, json: async () => snapshot }
    },
  })

  await fetchPromise
  await new Promise(r => setTimeout(r, 10))

  const breakdownHtml = elements.get('breakdown').innerHTML
  assert.match(breakdownHtml, /输入（缓存写入）/)
  assert.match(breakdownHtml, /2,648,091/)
  assert.match(breakdownHtml, /7\.4%/)
  assert.match(breakdownHtml, /92\.2%/)
  assert.equal(breakdownHtml.includes('99.6%'), false)

  const modelRowsHtml = elements.get('modelRows').innerHTML
  assert.match(modelRowsHtml, /2,648,091/)
  assert.equal((modelRowsHtml.match(/<td/g) ?? []).length, 9)

  const topSessionsHtml = elements.get('topSessions').innerHTML
  assert.match(topSessionsHtml, /2,648,091/)
  assert.equal((topSessionsHtml.match(/<td/g) ?? []).length, 9)
})
