import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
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

test('history counts a saved model report without claiming missing tokens or cost', async (t) => {
  const home = await mkdtemp(path.join(await realpath(os.tmpdir()), 'token-usage-timeline-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  t.mock.method(os, 'homedir', () => home)
  const sessionId = 'session-timeline'
  const folder = path.join(home, '.dsh', 'sessions', 'workspace', sessionId)
  await mkdir(folder, { recursive: true })
  const time = Date.parse('2026-12-14T09:00:00+08:00')
  const reportId = 'report-1'
  const request = { provider: 'deepseek-account', model: 'deepseek-flash', purpose: 'timeline-report' }
  await writeFile(path.join(folder, 'session.v4.jsonl'), [
    { type: 'session', id: sessionId },
    { type: 'plugin:timeline/request', seq: 1, time, data: { id: reportId, request } },
    { type: 'plugin:timeline/report', seq: 2, time: time + 1000, data: { report: { id: reportId, source: 'model' } } },
  ].map(event => JSON.stringify(event)).join('\n'))

  for (let attempt = 0; attempt < 2; attempt++) {
    const { ctx, routes } = createMockContext()
    new TokenUsageStats(ctx)
    const snapshot = await readSnapshot(routes, '?model=deepseek-flash')
    assert.equal(snapshot.totals.requestCount, 1)
    assert.equal(snapshot.totals.missingTimelineUsageCount, 1)
    assert.equal(snapshot.totals.totalTokens, 0)
    assert.deepEqual(snapshot.totals.costByCurrency, {})
    assert.deepEqual(snapshot.models.map(model => model.provider), ['deepseek-account'])
    assert.equal(snapshot.models[0].totals.missingTimelineUsageCount, 1)
  }
})

test('history pairs saved reports with the last matching dispatch without counting uncompleted requests', async (t) => {
  const home = await mkdtemp(path.join(await realpath(os.tmpdir()), 'token-usage-timeline-match-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  t.mock.method(os, 'homedir', () => home)
  const time = Date.parse('2026-12-14T09:00:00+08:00')
  const sessionId = 'session-timeline-match'
  const provider = 'deepseek-account'
  const model = 'deepseek-flash'
  const purpose = 'timeline-report'
  const events = []
  const add = (type, delta, data) => { events.push({ type, seq: events.length + 1, time: time + delta, data }) }
  const dispatch = (id, delta, owner = sessionId) => add('plugin:timeline/request', delta, { sessionId: owner, id, request: { provider, model, purpose } })
  const save = (id, delta, source = 'model', owner = sessionId) => add('plugin:timeline/report', delta, { sessionId: owner, report: { id, source } })
  dispatch('r1', 0)  // billed attempt, not the one that produced the saved report
  dispatch('r1', 50)
  save('r1', 65)
  dispatch('r2', 70)
  dispatch('r3', 80)
  save('r3', 85, 'no-activity')
  dispatch('r4', 90)
  save('r4', 95)
  dispatch('inherited', 96, 'original-session')
  save('inherited', 100, 'model', 'original-session')
  const ledger = [
    { id: 'first', time: time + 20, sessionId, provider, model, purpose, finishedNormally: false, usage: { inputTokens: 100, outputTokens: 10 } },
    { id: 'legacy', time: time + 60, sessionId, provider, model, purpose, usage: { inputTokens: 200, outputTokens: 20 } },
    { id: 'no-usage', time: time + 93, sessionId, provider, model, purpose, finishedNormally: true },
  ]
  await mkdir(path.join(home, '.dsh'), { recursive: true })
  await writeFile(path.join(home, '.dsh', 'token-usage-auxiliary.jsonl'), [...ledger, ledger[1]].map(row => JSON.stringify(row)).join('\n'))
  const { ctx, routes } = createMockContext({ sessions: [{ id: sessionId, events }] })
  new TokenUsageStats(ctx)
  const snapshot = await readSnapshot(routes, '?model=deepseek-flash')
  assert.equal(snapshot.totals.requestCount, 3)
  assert.equal(snapshot.totals.missingTimelineUsageCount, 1)
  assert.equal(snapshot.totals.totalTokens, 330)
})

async function readSnapshot(routes, query) {
  let body = ''
  await routes.get('/api/token-usage-stats')({ method: 'GET', url: '/api/token-usage-stats' + query }, {
    writeHead(status) { assert.equal(status, 200) },
    end(value) { body = value },
  })
  return JSON.parse(body)
}

test('official daily overview is returned separately from local filtered session usage', async (t) => {
  const home = await mkdtemp(path.join(await realpath(os.tmpdir()), 'token-usage-official-overview-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  t.mock.method(os, 'homedir', () => home)
  const official = {
    date: '2026-12-14',
    models: [{ model: 'deepseek-flash', requests: 8, tokens: 500_000, costCny: 1.25 }],
    search: { calls: 10, costCny: 0.05 },
  }
  await mkdir(path.join(home, '.dsh'))
  await writeFile(path.join(home, '.dsh', 'token-usage-official.json'), JSON.stringify(official))
  const { ctx, routes } = createMockContext()
  new TokenUsageStats(ctx)
  const snapshot = await readSnapshot(routes, '?model=deepseek-flash')
  assert.deepEqual(snapshot.officialUsage, official)
  assert.equal(snapshot.totals.requestCount, 0)
  assert.deepEqual(snapshot.totals.costByCurrency, {})
  assert.deepEqual(snapshot.topSessionsByCurrency.CNY, [])
})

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

  // An empty trailing sample must not erase usage already reported by the provider.
  await runStream(
    { provider: 'openai', model: 'gpt-6.2-sol', purpose: 'timeline-report', sessionId: 'sess-1', messages: [] },
    [
      { type: 'usage', usage: { inputTokens: 13, outputTokens: 7, totalTokens: 20 } },
      { type: 'usage', usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 } },
      { type: 'finish', reason: { kind: 'error', failure: { message: 'interrupted', code: 'TRANSPORT' } } },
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
  assert.equal(snap1.totals.requestCount, 3)
  assert.equal(snap1.totals.uncachedInputTokens, 333)
  assert.equal(snap1.totals.cacheReadTokens, 1000)
  assert.equal(snap1.totals.cacheWriteTokens, 300)
  assert.equal(snap1.totals.outputTokens, 72)
  assert.equal(snap1.totals.totalTokens, 1705)

  const auxFile = path.join(home, '.dsh', 'token-usage-auxiliary.jsonl')
  const lines = (await readFile(auxFile, 'utf8')).trim().split('\n')
  assert.equal(lines.length, 3)

  // 5. Remounting loads persisted records and _rehydrate does not double-count
  const { ctx: ctx2 } = createMockContext()
  const stats2 = new TokenUsageStats(ctx2)
  assert.equal(stats2.snapshot().totals.requestCount, 3)
  assert.equal(stats2.snapshot().totals.totalTokens, 1705)
  await stats2._rehydrate()
  assert.equal(stats2.snapshot().totals.requestCount, 3)
  assert.equal(stats2.snapshot().totals.totalTokens, 1705)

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
  const costCard = html.match(/<section class="cards">\s*<article[^>]+>([\s\S]*?)<\/article>/)?.[1]
  assert.ok(costCard, 'dashboard starts with the KPI grid and its cost card')
  assert.equal((costCard.match(/class="cost-line"/g) ?? []).length, 2)
  assert.match(costCard, /已计价金额[\s\S]*id="costCNY"[\s\S]*id="costUSD"/)
  assert.doesNotMatch(html, /id="officialUsage"|账单明细/)
  assert.doesNotMatch(html, /officialSearchCost|工具搜索另计|官方模型费|<sup>\*<\/sup>/)
  assert.match(html, /本地消耗 TOP 5 对话/)
  assert.match(html, /本地消费金额（CNY）/)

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
    officialUsage: {
      date: new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10),
      models: [{ model: 'deepseek-flash', requests: 8, tokens: 500_000, costCny: 1.25 }],
      search: { calls: 10, costCny: 0.05 },
    },
    totals: {
      requestCount: 352,
      missingTimelineUsageCount: 5,
      uncachedInputTokens: 1056,
      cacheReadTokens: 33_096_568,
      cacheWriteTokens: 2_648_091,
      outputTokens: 136_965,
      totalTokens: 35_882_680,
      costByCurrency: { CNY: 0.50, USD: 11.3016 },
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
      {
        provider: 'deepseek-account',
        model: 'deepseek-flash',
        totals: {
          requestCount: 7,
          missingTimelineUsageCount: 5,
          uncachedInputTokens: 200_000,
          cacheReadTokens: 100_000,
          cacheWriteTokens: 0,
          outputTokens: 2_000,
          totalTokens: 302_000,
          costByCurrency: { CNY: 0.50 },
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
          id: 'session-fixture-ranking',
          title: '统计测试会话',
          lastTime: Date.UTC(2026, 11, 14, 2, 11),
          totals: {
            requestCount: 104,
            missingTimelineUsageCount: 3,
            uncachedInputTokens: 312,
            cacheReadTokens: 12_410_056,
            cacheWriteTokens: 2_648_091,
            outputTokens: 50_526,
            totalTokens: 15_108_985,
            costByCurrency: { CNY: 0.20, USD: 4.57 },
            unpricedUsageCount: 0,
          },
        },
      ],
    },
  }

  let fetchDone
  let refresh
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
    setInterval(fn) { refresh = fn; return 1 },
    setTimeout,
    clearTimeout,
    fetch: async () => {
      queueMicrotask(fetchDone)
      return { ok: true, json: async () => snapshot }
    },
  })

  await fetchPromise
  await new Promise(r => setTimeout(r, 10))

  assert.equal(elements.get('costCNY').textContent, '1.30')
  assert.match(elements.get('costCNY').title, /DeepSeek 官方账单/)
  assert.equal(elements.get('costUSD').textContent, '11.30')
  assert.equal(elements.get('requests').textContent, '352')
  assert.equal(elements.get('missingTimelineUsage').textContent, '其中 5 次报告用量缺失')
  assert.equal(elements.get('missingTimelineUsage').hidden, false)

  const breakdownHtml = elements.get('breakdown').innerHTML
  assert.match(breakdownHtml, /输入（缓存写入）/)
  assert.match(breakdownHtml, /2,648,091/)
  assert.match(breakdownHtml, /7\.4%/)
  assert.match(breakdownHtml, /92\.2%/)
  assert.equal(breakdownHtml.includes('99.6%'), false)

  const modelRowsHtml = elements.get('modelRows').innerHTML
  assert.match(modelRowsHtml, /2,648,091/)
  assert.equal((modelRowsHtml.match(/<td/g) ?? []).length, 18)
  assert.match(modelRowsHtml, /<td>7<\/td>/)
  assert.match(modelRowsHtml, /302,000<\/td><td><div>CNY 1\.30<\/div><\/td>/)
  assert.doesNotMatch(modelRowsHtml, /CNY (0\.50|1\.25)|<sup>|官方模型费/)

  const topSessionsHtml = elements.get('topSessions').innerHTML
  assert.match(topSessionsHtml, /2,648,091/)
  assert.equal((topSessionsHtml.match(/<td/g) ?? []).length, 9)
  assert.match(topSessionsHtml, /CNY 0\.20/)
  assert.match(topSessionsHtml, /<td>104<\/td>/)
  assert.doesNotMatch(topSessionsHtml, /CNY 1\.(25|30)|<sup>/)

  elements.get('range').value = '3d'
  await refresh()
  assert.equal(elements.get('costCNY').textContent, '0.50')
  assert.equal(elements.get('costCNY').title, '')
  assert.match(elements.get('modelRows').innerHTML, /CNY 0\.50/)
  elements.get('range').value = 'today'
  snapshot.officialUsage.date = '2026-01-01'
  await refresh()
  assert.equal(elements.get('costCNY').textContent, '0.50')
  assert.equal(elements.get('costUSD').textContent, '11.30')
  snapshot.officialUsage.date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
  snapshot.models.pop()
  await refresh()
  assert.match(elements.get('modelRows').innerHTML, /deepseek-account<\/td>(<td>—<\/td>){6}<td><div>CNY 1\.30/)
  snapshot.officialUsage.models.push({ model: 'deepseek-pro', requests: 1, tokens: 100, costCny: 1 })
  await refresh()
  assert.equal(elements.get('costCNY').textContent, '2.30')
  assert.match(elements.get('modelRows').innerHTML, /CNY 1\.25/)
  assert.match(elements.get('modelRows').innerHTML, /CNY 1\.00/)
})
