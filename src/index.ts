/**
 * Cross-session token usage, request count, and optional cost analytics, with
 * a self-contained web dashboard served from the same plugin.
 *
 * @module dsh-token-usage-stats
 */

import { Service } from '@deepseek-ai/cordis'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { deepFreeze } from '@deepseek-ai/dsh-util-values'
import type { GenerateOptions, StreamChunk, TokenUsage } from '@deepseek-ai/dsh-llm'
import type { Session, SessionEvent, SessionId } from '@deepseek-ai/dsh-session'
import type { SessionPersistence } from '@deepseek-ai/dsh-session-persistence'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-session-title'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { zstdDecompress } from 'node:zlib'
import os from 'node:os'
import path from 'node:path'
import { renderUsageDashboard } from './dashboard.ts'
import { parseTokenUsageStatsQuery } from './routes.ts'
import { acceptsRunningDsh, checkGitHubUpdate } from './github-update.ts'
import { UPDATE_CHECK_PATH } from './update-channel.ts'
import { readOfficialUsage } from './official-usage.ts'
import type {
  BillingCurrency,
  CostByCurrency,
  ModelPricing,
  ModelPriceTier,
  ModelUsage,
  PeakInterval,
  PricingConfigPayload,
  SessionUsage,
  TokenUsageStatsConfig,
  TokenUsageStatsQuery,
  TokenUsageStatsSnapshot,
  UsageSeriesPoint,
  UsageTotals,
} from './types.ts'

export type * from './types.ts'

/** One dispatched model request retained for request-count bucketing. */
interface RequestRecord {
  readonly sessionId: SessionId
  readonly time: number
  readonly provider: string
  readonly model: string
  readonly missingTimelineUsage?: boolean
}

/** One provider-reported usage sample retained for one model call. */
interface UsageRecord extends RequestRecord {
  readonly usage: TokenUsage
}

/** One persisted auxiliary LLM call captured from the `llm/stream` waterfall. */
interface AuxiliaryUsageRecord {
  readonly id: string
  readonly sessionId: SessionId
  readonly time: number
  readonly provider: string
  readonly model: string
  readonly purpose: string
  readonly finishedNormally?: boolean
  readonly usage?: TokenUsage
}

interface TimelineDispatch {
  readonly start: number
  readonly provider: string
  readonly model: string
}

interface TimelineCompletion extends TimelineDispatch {
  readonly end: number
}

/** Per-session replay cursor and current route facts. */
interface SessionState {
  consumedEvents: number
  provider: string | undefined
  model: string | undefined
}

/** Parsed minutes range for fast peak comparison. */
interface ResolvedPeakInterval {
  readonly start: string
  readonly end: string
  readonly startMinutes: number
  readonly endMinutes: number
}

interface ResolvedPeakSchedule {
  readonly weekendOffpeak: boolean
  readonly intervals: readonly ResolvedPeakInterval[]
}

/** Validated plugin configuration. */
interface ResolvedConfig {
  readonly peakSchedule: ResolvedPeakSchedule
  readonly pricing: Readonly<Record<string, Readonly<ModelPricing>>>
}

function getPricingStoragePath(): string {
  const dshDir = path.join(os.homedir(), '.dsh')
  if (!existsSync(dshDir)) {
    try { mkdirSync(dshDir, { recursive: true }) } catch {}
  }
  return path.join(dshDir, 'token-usage-pricing.json')
}

function loadPersistedPricing(): TokenUsageStatsConfig | undefined {
  try {
    const file = getPricingStoragePath()
    if (existsSync(file)) {
      const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
      return JSON.parse(raw) as TokenUsageStatsConfig
    }
  } catch (err) {
    console.error('[token-usage-stats] failed to read token-usage-pricing.json:', err)
  }
  return undefined
}

function savePersistedPricing(payload: PricingConfigPayload): void {
  const file = getPricingStoragePath()
  writeFileSync(file, JSON.stringify(payload, null, 2), 'utf8')
}

function hasPositiveTokens(usage: TokenUsage): boolean {
  return usage.inputTokens > 0
    || usage.outputTokens > 0
    || (usage.cacheReadTokens ?? 0) > 0
    || (usage.cacheWriteTokens ?? 0) > 0
}

function sanitizeUsage(raw: unknown): TokenUsage | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined
  const obj = raw as Record<string, unknown>
  if (!isNonNegativeFinite(obj.inputTokens) || !isNonNegativeFinite(obj.outputTokens)) {
    return undefined
  }
  return {
    inputTokens: obj.inputTokens,
    outputTokens: obj.outputTokens,
    ...(isNonNegativeFinite(obj.totalTokens) ? { totalTokens: obj.totalTokens } : {}),
    ...(isNonNegativeFinite(obj.cacheReadTokens) ? { cacheReadTokens: obj.cacheReadTokens } : {}),
    ...(isNonNegativeFinite(obj.cacheWriteTokens) ? { cacheWriteTokens: obj.cacheWriteTokens } : {}),
    ...(isNonNegativeFinite(obj.reasoningTokens) ? { reasoningTokens: obj.reasoningTokens } : {}),
  }
}

function getAuxiliaryStoragePath(): string {
  return path.join(os.homedir(), '.dsh', 'token-usage-auxiliary.jsonl')
}

function appendPersistedAuxiliary(record: AuxiliaryUsageRecord): void {
  const file = getAuxiliaryStoragePath()
  const dir = path.dirname(file)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  appendFileSync(file, `${JSON.stringify(record)}\n`, 'utf8')
}

function parsePersistedAuxiliaryLine(line: string): AuxiliaryUsageRecord | undefined {
  const trimmed = line.trim()
  if (!trimmed) return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined
  const obj = parsed as Record<string, unknown>
  if (
    typeof obj.id !== 'string' || obj.id.length === 0
    || typeof obj.sessionId !== 'string' || obj.sessionId.length === 0
    || typeof obj.provider !== 'string' || obj.provider.length === 0
    || typeof obj.model !== 'string' || obj.model.length === 0
    || typeof obj.purpose !== 'string' || obj.purpose.length === 0
    || typeof obj.time !== 'number' || !Number.isFinite(obj.time)
  ) {
    return undefined
  }
  let usage: TokenUsage | undefined
  if (obj.usage !== undefined) {
    usage = sanitizeUsage(obj.usage)
    if (usage === undefined) return undefined
  }
  return {
    id: obj.id,
    sessionId: obj.sessionId as SessionId,
    time: obj.time,
    provider: obj.provider,
    model: obj.model,
    purpose: obj.purpose,
    ...(typeof obj.finishedNormally === 'boolean' ? { finishedNormally: obj.finishedNormally } : {}),
    ...(usage !== undefined ? { usage } : {}),
  }
}

const ZSTD_MAGIC = 0xFD2FB528

interface ZstdFrameRange {
  readonly start: number
  readonly end: number
}

function scanConcatenatedZstdFrames(buffer: Buffer): ZstdFrameRange[] {
  const frames: ZstdFrameRange[] = []
  let offset = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4) break
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) break
    offset += 4
    if (offset === buffer.length) break
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 0x20) !== 0
    const checksum = (descriptor & 0x04) !== 0
    const dictionaryFlag = descriptor & 0x03
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag
    const remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    if (buffer.length - offset < remainingHeaderBytes) break
    offset += remainingHeaderBytes
    for (;;) {
      if (buffer.length - offset < 3) break
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 0x03
      const blockSize = blockHeader >>> 3
      const payloadBytes = blockType === 0x01 ? 1 : blockSize
      if (buffer.length - offset < payloadBytes) break
      offset += payloadBytes
      if (lastBlock) break
    }
    if (checksum) {
      if (buffer.length - offset < 4) break
      offset += 4
    }
    frames.push({ start, end: offset })
  }
  return frames
}

async function decompressConcatenatedZstd(buffer: Buffer): Promise<string> {
  const frames = scanConcatenatedZstdFrames(buffer)
  if (frames.length === 0) {
    return await new Promise<string>((resolve) => {
      zstdDecompress(buffer, (err, out) => {
        if (err || !out) resolve('')
        else resolve(out.toString('utf8'))
      })
    })
  }
  let result = ''
  for (const f of frames) {
    const slice = buffer.subarray(f.start, f.end)
    const chunk = await new Promise<string>((resolve) => {
      zstdDecompress(slice, (err, out) => {
        if (err || !out) resolve('')
        else resolve(out.toString('utf8'))
      })
    })
    result += chunk
  }
  return result
}

const DEFAULT_PEAK_INTERVALS: readonly PeakInterval[] = [
  { start: '09:00', end: '12:00' },
  { start: '14:00', end: '18:00' },
]

function parseTimeString(timeStr: string, field: string): { minutes: number; formatted: string } {
  if (typeof timeStr !== 'string') {
    throw new Error(`TokenUsageStatsConfig: peakSchedule interval "${field}" must be a string, got ${typeof timeStr}`)
  }
  const clean = timeStr.replace(/：/g, ':').trim().replace(/\s+/g, '')
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(clean)
  if (!match) {
    throw new Error(`TokenUsageStatsConfig: peakSchedule interval "${field}" must be "HH:MM" (00:00 - 23:59), got "${timeStr}"`)
  }
  // oxlint-disable-next-line typescript/no-non-null-assertion
  const h = Number.parseInt(match[1]!, 10)
  // oxlint-disable-next-line typescript/no-non-null-assertion
  const m = Number.parseInt(match[2]!, 10)
  const formatted = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  return { minutes: h * 60 + m, formatted }
}

/** Local mutable face used while building readonly public values. */
type Mutable<T> = { -readonly [K in keyof T]: T[K] }

const PRICING_KEYS = new Set([
  'uncachedInputPerMillion',
  'cacheReadPerMillion',
  'cacheWritePerMillion',
  'outputPerMillion',
])

/**
 * Upper bound on series buckets. Guards the unauthenticated API against
 * range amplification (`from=0&granularity=hour` alone would allocate ~496k
 * buckets from epoch). Hourly buckets cover ~13 months and daily ~27 years,
 * so legitimate dashboard ranges stay under the cap; an explicit or implied
 * wider range is rejected as a query error.
 */
const MAX_SERIES_BUCKETS = 10_000

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

/** Reject stale or misspelled keys and malformed pricing before defaults can hide them. */
function validateConfig(config: TokenUsageStatsConfig): ResolvedConfig {
  if (typeof config !== 'object' || config === null || Array.isArray(config)) {
    throw new Error('TokenUsageStatsConfig: config must be an object')
  }
  const allowed = new Set(['currency', 'pricing', 'peakSchedule'])
  for (const key of Object.keys(config)) {
    if (!allowed.has(key)) {
      throw new Error(`TokenUsageStatsConfig: unknown key "${key}"`)
    }
  }

  let weekendOffpeak = true
  const intervals: ResolvedPeakInterval[] = []
  if (config.peakSchedule !== undefined) {
    if (typeof config.peakSchedule !== 'object' || config.peakSchedule === null || Array.isArray(config.peakSchedule)) {
      throw new Error('TokenUsageStatsConfig: peakSchedule must be an object')
    }
    if (config.peakSchedule.weekendOffpeak !== undefined) {
      if (typeof config.peakSchedule.weekendOffpeak !== 'boolean') {
        throw new Error('TokenUsageStatsConfig: peakSchedule.weekendOffpeak must be a boolean')
      }
      weekendOffpeak = config.peakSchedule.weekendOffpeak
    }
    const rawIntervals = config.peakSchedule.intervals ?? DEFAULT_PEAK_INTERVALS
    if (!Array.isArray(rawIntervals)) {
      throw new Error('TokenUsageStatsConfig: peakSchedule.intervals must be an array')
    }
    for (let i = 0; i < rawIntervals.length; i++) {
      // oxlint-disable-next-line typescript/no-non-null-assertion
      const item = rawIntervals[i]!
      if (typeof item !== 'object' || item === null) {
        throw new Error(`TokenUsageStatsConfig: peakSchedule.intervals[${i}] must be an object`)
      }
      const parsedStart = parseTimeString(item.start, `intervals[${i}].start`)
      const parsedEnd = parseTimeString(item.end, `intervals[${i}].end`)
      intervals.push({
        start: parsedStart.formatted,
        end: parsedEnd.formatted,
        startMinutes: parsedStart.minutes,
        endMinutes: parsedEnd.minutes,
      })
    }
  } else {
    for (const item of DEFAULT_PEAK_INTERVALS) {
      intervals.push({
        start: item.start,
        end: item.end,
        startMinutes: parseTimeString(item.start, 'default.start').minutes,
        endMinutes: parseTimeString(item.end, 'default.end').minutes,
      })
    }
  }

  const parseTier = (value: Readonly<ModelPriceTier>, path: string): Mutable<ModelPriceTier> => {
    for (const key of Object.keys(value)) {
      if (!PRICING_KEYS.has(key)) {
        throw new Error(`TokenUsageStatsConfig: pricing "${path}" has unknown key "${key}"`)
      }
    }
    const tier: Mutable<ModelPriceTier> = {}
    const check = (
      key: 'uncachedInputPerMillion' | 'cacheReadPerMillion' | 'cacheWritePerMillion' | 'outputPerMillion',
    ): void => {
      const entry = value[key]
      if (entry !== undefined) {
        if (!isNonNegativeFinite(entry)) {
          throw new Error(`TokenUsageStatsConfig: pricing "${path}.${key}" must be a non-negative finite number`)
        }
        tier[key] = entry
      }
    }
    check('uncachedInputPerMillion')
    check('cacheReadPerMillion')
    check('cacheWritePerMillion')
    check('outputPerMillion')
    return tier
  }

  const pricing: Record<string, ModelPricing> = {}
  if (config.pricing !== undefined) {
    if (typeof config.pricing !== 'object' || config.pricing === null || Array.isArray(config.pricing)) {
      throw new Error('TokenUsageStatsConfig: pricing must be a record')
    }
    for (const [model, value] of Object.entries(config.pricing)) {
      if (model.length === 0) {
        throw new Error('TokenUsageStatsConfig: pricing model must be a non-empty string')
      }
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new Error(`TokenUsageStatsConfig: pricing for "${model}" must be an object`)
      }
      const { currency, ...rates } = value
      if (currency !== undefined && currency !== 'CNY' && currency !== 'USD') {
        throw new Error(`TokenUsageStatsConfig: pricing "${model}.currency" must be CNY or USD`)
      }
      const keys = Object.keys(rates)
      const hasTier = keys.includes('peak') || keys.includes('offpeak')
      const allowed = new Set(hasTier ? [...PRICING_KEYS, 'peak', 'offpeak'] : [...PRICING_KEYS])
      for (const key of keys) {
        if (!allowed.has(key)) {
          throw new Error(`TokenUsageStatsConfig: pricing for "${model}" has unknown key "${key}"`)
        }
      }
      const price: Mutable<ModelPricing> = currency === undefined ? {} : { currency }
      if (hasTier) {
        if (value.peak !== undefined) {
          if (typeof value.peak !== 'object' || value.peak === null || Array.isArray(value.peak)) {
            throw new Error(`TokenUsageStatsConfig: pricing "${model}.peak" must be an object`)
          }
          price.peak = deepFreeze(parseTier(value.peak, `${model}.peak`))
        }
        if (value.offpeak !== undefined) {
          if (typeof value.offpeak !== 'object' || value.offpeak === null || Array.isArray(value.offpeak)) {
            throw new Error(`TokenUsageStatsConfig: pricing "${model}.offpeak" must be an object`)
          }
          price.offpeak = deepFreeze(parseTier(value.offpeak, `${model}.offpeak`))
        }
      } else {
        Object.assign(price, parseTier(rates, model))
      }
      pricing[model] = deepFreeze(price)
    }
  }

  return deepFreeze({
    peakSchedule: deepFreeze({
      weekendOffpeak,
      intervals: deepFreeze(intervals),
    }),
    pricing: deepFreeze(pricing),
  })
}

/** Floor a timestamp to a UTC hour or day boundary. */
function startOfBucket(time: number, granularity: 'hour' | 'day'): number {
  const date = new Date(time)
  if (granularity === 'day') {
    date.setUTCHours(0, 0, 0, 0)
  } else {
    date.setUTCMinutes(0, 0, 0)
  }
  return date.getTime()
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    tokenUsageStats: TokenUsageStats
  }
}

/**
 * Replay-aware cross-session usage analytics service.
 *
 * The service observes `session/event`, replays already-live sessions on mount,
 * and keeps per-step usage samples so a later final `assistant/message` replaces
 * an earlier usage chunk instead of double counting. Completed chat calls and
 * model-backed compaction summaries are counted separately.
 */
export class TokenUsageStats extends Service {
  static inject = ['sessions']
  // Schemastery preserves untrusted loader keys on an empty object schema;
  // validateConfig rejects unknown keys and validates nested pricing manually.
  static Config: z<TokenUsageStatsConfig> = z.object({})

  private config: ResolvedConfig
  private readonly usageByCall = new Map<string, number>()
  private readonly usageRecords: UsageRecord[] = []
  private readonly requestByCall = new Map<string, number>()
  private readonly requestRecords: RequestRecord[] = []
  private readonly timelineDispatches = new Map<SessionId, Map<string, TimelineDispatch>>()
  private readonly timelineCompletions = new Map<SessionId, Map<string, TimelineCompletion>>()
  private readonly timelineCaptures = new Map<SessionId, Map<string, AuxiliaryUsageRecord>>()
  private readonly states = new WeakMap<Session, SessionState>()
  private readonly persistedSeq = new Map<SessionId, number>()
  private readonly persistedRevisions = new Map<SessionId, string>()
  /** Latest folded `session/title` text per session (last-wins). */
  private readonly titles = new Map<SessionId, string>()
  /** Persistent map from sessionId to last detected model/provider. */
  private readonly sessionModels = new Map<SessionId, { provider?: string | undefined; model?: string | undefined }>()
  private persistence: SessionPersistence | undefined
  private auxiliaryFileRevision: string | undefined
  private auxiliaryWriteWarning = false
  private lastRehydrateTime = 0
  private rehydrating: Promise<void> | undefined
  private firstRehydratePromise: Promise<void> | undefined
  private isFirstRehydrated = false

  /** Trigger non-blocking background rehydration throttled to at most once per 4 seconds. */
  private async _scheduleRehydrate(): Promise<void> {
    const now = Date.now()
    if (now - this.lastRehydrateTime < 4000 || this.rehydrating !== undefined) {
      return
    }
    this.lastRehydrateTime = now
    try {
      this.rehydrating = this._rehydrate()
      await this.rehydrating
    } catch {
      // Ignore background rehydration error
    } finally {
      this.rehydrating = undefined
    }
  }

  constructor(ctx: Context, config: TokenUsageStatsConfig = {}) {
    super(ctx, 'tokenUsageStats')
    const persisted = loadPersistedPricing()
    const merged = persisted
      ? {
          ...config,
          ...persisted,
          pricing: { ...(config.pricing ?? {}), ...(persisted.pricing ?? {}) },
        }
      : config
    this.config = validateConfig(merged)

    for (const session of ctx.sessions.list()) this._sync(session)
    this._loadPersistedAuxiliary()

    // Immediately trigger initial rehydration so analytics are populated
    this.firstRehydratePromise = this._rehydrate().then(
      () => {
        this.isFirstRehydrated = true
      },
      (error: unknown) => {
        this.isFirstRehydrated = true
        this.ctx.logger.warn(`token usage stats: initial rehydration failed: ${String(error)}`)
      },
    )

    ctx.inject(['sessionPersistence'], (persistenceCtx) => {
      this.persistence = persistenceCtx.sessionPersistence
    })
    // Serve the dashboard from this plugin when the webserver is present (the
    // web profile); a headless profile simply never mounts the routes.
    ctx.inject(['webServer'], (webCtx) => {
      webCtx.effect(() => {
        const removePage = webCtx.webServer.register({
          kind: 'exact',
          path: '/token-usage-stats',
          handler: (req, res) => {
            if (req.method !== 'GET' && req.method !== 'HEAD') {
              res.writeHead(405)
              res.end()
              return
            }
            res.writeHead(200, {
              'content-type': 'text/html; charset=utf-8',
              'cache-control': 'no-store',
            })
            if (req.method === 'HEAD') {
              res.end()
            } else {
              res.end(renderUsageDashboard())
            }
          },
        })
        const removeApi = webCtx.webServer.register({
          kind: 'exact',
          path: '/api/token-usage-stats',
          handler: async (req, res) => {
            if (req.method !== 'GET' && req.method !== 'HEAD') {
              res.writeHead(405)
              res.end()
              return
            }
            // Ensure first rehydrate has completed before returning snapshot
            if (!this.isFirstRehydrated && this.firstRehydratePromise) {
              await this.firstRehydratePromise
            }

            // Trigger background sync without blocking this response
            void this._scheduleRehydrate()

            // node:http always sets url on server requests; `?? '/'` keeps the
            // fallback valid for the optional IncomingMessage.url type.
            const url = new URL(req.url ?? '/', 'http://x')
            let snapshot
            try {
              snapshot = this.snapshot(parseTokenUsageStatsQuery(url.searchParams))
            } catch (error) {
              // A rejected series range (e.g. from/to spanning more than the bucket
              // cap) is a client query error, not a server fault.
              res.writeHead(400, {
                'content-type': 'application/json; charset=utf-8',
                'cache-control': 'no-store',
              })
              res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }))
              return
            }
            res.writeHead(200, {
              'content-type': 'application/json; charset=utf-8',
              'cache-control': 'no-store',
            })
            if (req.method === 'HEAD') {
              res.end()
            } else {
              res.end(JSON.stringify(snapshot))
            }
          },
        })
        const removePricingApi = webCtx.webServer.register({
          kind: 'exact',
          path: '/api/token-usage-stats/pricing',
          handler: (req, res) => {
            if (req.method === 'GET') {
              res.writeHead(200, {
                'content-type': 'application/json; charset=utf-8',
                'cache-control': 'no-store',
              })
              res.end(JSON.stringify(this.getPricingConfig()))
              return
            }
            if (req.method === 'POST') {
              let body = ''
              req.setEncoding('utf8')
              req.on('data', (chunk) => {
                body += chunk
              })
              req.on('end', () => {
                try {
                  const payload = JSON.parse(body) as PricingConfigPayload
                  this.updatePricingConfig(payload)
                  res.writeHead(200, {
                    'content-type': 'application/json; charset=utf-8',
                    'cache-control': 'no-store',
                  })
                  res.end(JSON.stringify({ ok: true }))
                } catch (error) {
                  res.writeHead(400, {
                    'content-type': 'application/json; charset=utf-8',
                    'cache-control': 'no-store',
                  })
                  res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }))
                }
              })
              return
            }
            res.writeHead(405)
            res.end()
          },
        })
        const removeUpdateApi = webCtx.webServer.register({
          kind: 'exact',
          path: UPDATE_CHECK_PATH,
          handler: async (req, res) => {
            if (req.method !== 'GET') {
              res.writeHead(405, { allow: 'GET' })
              res.end()
              return
            }
            const installed = new URL(req.url ?? '/', 'http://localhost').searchParams.get('installed') ?? ''
            try {
              const report = await checkGitHubUpdate(installed, acceptsRunningDsh)
              res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
              res.end(JSON.stringify(report))
            } catch {
              res.writeHead(502, { 'cache-control': 'no-store' })
              res.end()
            }
          },
        })
        return () => {
          removePage()
          removeApi()
          removePricingApi()
          removeUpdateApi()
        }
      }, 'token-usage-stats: dashboard routes')
    })
    ctx.on('session/event', (session) => {
      this._sync(session)
    })
    ctx.on('llm/stream', (options, next) => {
      // LlmRequestPurposeMap may be empty in this package, so widen before comparing.
      const purpose: string | undefined = options.purpose
      if (purpose === undefined || purpose === 'compaction') {
        return next()
      }
      return this._observeAuxiliaryStream(options, next(), purpose)
    }, { global: true })
  }

  /** Return the currently effective pricing settings and schedule. */
  getPricingConfig(): PricingConfigPayload {
    const rawPricing: Record<string, ModelPricing> = {}
    for (const [model, p] of Object.entries(this.config.pricing)) {
      rawPricing[model] = p
    }
    return {
      peakSchedule: {
        weekendOffpeak: this.config.peakSchedule.weekendOffpeak,
        intervals: this.config.peakSchedule.intervals.map(({ start, end }) => ({ start, end })),
      },
      pricing: rawPricing,
    }
  }

  /** Persist validated pricing rules before applying them in memory. */
  updatePricingConfig(payload: PricingConfigPayload): void {
    if (payload === null || typeof payload !== 'object' || !Object.hasOwn(payload, 'pricing')) {
      throw new Error('价格配置必须包含模型定价')
    }
    if (Object.hasOwn(payload, 'currency')) {
      // An old dashboard would otherwise overwrite individually confirmed currencies.
      throw new Error('价格配置已改为按模型设置币种，请刷新页面后重试')
    }
    const resolved = validateConfig(payload)
    savePersistedPricing(payload)
    this.config = resolved
  }

  /**
   * Return a detached immutable analytics snapshot.
   * @param query - optional time/model/granularity filters.
   * @returns aggregate totals, per-model totals, and time-bucketed series.
   * @throws RangeError when the filtered series range would exceed the
   *   {@link MAX_SERIES_BUCKETS} bucket cap (an explicit from/to spanning too
   *   wide, or records so far apart they imply more buckets than the cap).
   */
  snapshot(query: TokenUsageStatsQuery = {}): TokenUsageStatsSnapshot {
    const from = query.from
    const to = query.to
    const model = query.model
    const granularity = query.granularity ?? 'hour'
    const inRange = (time: number): boolean =>
      (from === undefined || time >= from) && (to === undefined || time <= to)
    const matches = (value: string): boolean => model === undefined || value === model

    const usageRecords = this.usageRecords.filter(record => inRange(record.time) && matches(record.model))
    const requestRecords = this.requestRecords.filter(record => inRange(record.time) && matches(record.model))
    for (const missing of this._missingTimelineRequests()) {
      if (inRange(missing.time) && matches(missing.model)) requestRecords.push(missing)
    }
    const officialUsage = readOfficialUsage(path.join(os.homedir(), '.dsh', 'token-usage-official.json'))

    return deepFreeze({
      ...(officialUsage === undefined ? {} : { officialUsage }),
      totals: this._totals(usageRecords, requestRecords),
      models: this._models(usageRecords, requestRecords),
      series: this._series(usageRecords, requestRecords, from, to, granularity),
      topSessionsByCurrency: this._topSessions(usageRecords, requestRecords),
    })
  }

  /** Catch one session's fold up to the current durable tail. */
  private _sync(session: Session): void {
    let state = this.states.get(session)
    if (state === undefined) {
      const remembered = this.sessionModels.get(session.id)
      state = {
        consumedEvents: this.persistedSeq.get(session.id) ?? 0,
        provider: remembered?.provider,
        model: remembered?.model,
      }
      this.states.set(session, state)
    }

    const events = (session as unknown as { events?: readonly SessionEvent[] }).events ?? session.snapshotEvents()
    // 若尚未记住模型，从现有事件中前向快速检索
    if (!state.model && events.length > 0) {
      for (let i = 0; i < events.length; i++) {
        const ev = events[i]
        if (ev?.type === 'request/context') {
          state.provider = ev.data.provider
          state.model = ev.data.model
          if (state.model) break
        } else if (ev?.type === 'request/header') {
          state.provider = ev.data.header.config.provider
          state.model = ev.data.header.config.model
          if (state.model) break
        }
      }
      if (state.model) {
        this.sessionModels.set(session.id, { provider: state.provider, model: state.model })
      }
    }

    while (state.consumedEvents < events.length) {
      // Session construction validates contiguous seqs, so the current index exists.
      // oxlint-disable-next-line typescript/no-non-null-assertion
      const event = events[state.consumedEvents]!
      this._foldEvent(session.id, state, event)
      state.consumedEvents += 1
    }
  }

  /**
   * Directly read and parse session events from a specific log file,
   * handling concatenated Zstandard frames and plain JSONL.
   */
  private async _readEventsFromFile(targetFile: string): Promise<readonly SessionEvent[]> {
    const isZstd = targetFile.endsWith('.zstd')
    let rawText = ''
    try {
      if (isZstd) {
        const buf = readFileSync(targetFile)
        rawText = await decompressConcatenatedZstd(buf)
      } else {
        rawText = readFileSync(targetFile, 'utf8')
      }
    } catch {
      return []
    }
    if (!rawText) return []
    const lines = rawText.trim().split('\n')
    const events: SessionEvent[] = []
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]!.trim()
      if (!line) continue
      try {
        const ev = JSON.parse(line) as SessionEvent
        if (ev && typeof ev === 'object' && typeof ev.type === 'string') {
          events.push(ev)
        }
      } catch {}
    }
    return events
  }

  /**
   * Discover all stored sessions across all workspace project directories and all
   * format generations (session.jsonl.zstd, session.v1.jsonl, session.v2.jsonl.zstd, etc.).
   */
  private _discoverAllPersistedSessions(): Array<{ id: SessionId; filePath: string; revision: string }> {
    const root = (this.persistence as unknown as { root?: string })?.root
      ?? path.join(os.homedir(), '.dsh', 'sessions')
    if (!existsSync(root)) return []
    const targets: Array<{ id: SessionId; filePath: string; revision: string }> = []
    const seenIds = new Set<string>()

    let projects: string[] = []
    try {
      projects = readdirSync(root)
    } catch {
      return []
    }

    for (const p of projects) {
      const pPath = path.join(root, p)
      try {
        if (!statSync(pPath).isDirectory()) continue
      } catch {
        continue
      }
      let sDirs: string[] = []
      try {
        sDirs = readdirSync(pPath)
      } catch {
        continue
      }
      for (const s of sDirs) {
        if (seenIds.has(s)) continue
        const sPath = path.join(pPath, s)
        try {
          if (!statSync(sPath).isDirectory()) continue
          const files = readdirSync(sPath).filter(f => f.startsWith('session') && (f.endsWith('.zstd') || f.endsWith('.jsonl')))
          if (files.length === 0) continue
          files.sort().reverse()
          const targetFile = path.join(sPath, files[0]!)
          const st = statSync(targetFile)
          const revision = `${Math.floor(st.mtimeMs)}-${st.size}`
          seenIds.add(s)
          targets.push({
            id: s as SessionId,
            filePath: targetFile,
            revision,
          })
        } catch {}
      }
    }
    return targets
  }

  /**
   * Replay materialized persisted sessions so a process restart keeps the
   * aggregate. Live sessions are skipped: their constructor-time sync already
   * counted the same log, and a persisted session opened later starts its live
   * fold after the replayed seq.
   */
  private async _rehydrate(sessionPersistence?: SessionPersistence): Promise<void> {
    this._loadPersistedAuxiliary()
    const sp = sessionPersistence ?? this.persistence
    if (sp) this.persistence = sp

    // 自主全项目跨版本扫描：发现所有工作区下的各版本（v0, v1, v2 等）会话文件
    const discovered = this._discoverAllPersistedSessions()

    for (const item of discovered) {
      const id = item.id
      const rev = item.revision
      const lastRev = this.persistedRevisions.get(id)
      const lastSeq = this.persistedSeq.get(id) ?? 0

      // Revision 守卫：文件修改时间与大小一致且已水合过，0 毫秒跳过，无 I/O
      if (rev !== undefined && lastRev !== undefined && lastRev === rev && lastSeq > 0) {
        continue
      }

      // 让出事件循环微任务，杜绝大批量文件处理卡死主线程
      await new Promise(resolve => setImmediate(resolve))

      const events = await this._readEventsFromFile(item.filePath)

      if (rev !== undefined) {
        this.persistedRevisions.set(id, rev)
      }

      if (events.length <= lastSeq) continue

      this.persistedSeq.set(id, events.length)
      const live = this.ctx.sessions.get(id)
      if (live !== undefined) {
        const liveState = this.states.get(live)
        if (liveState !== undefined && liveState.consumedEvents >= events.length) continue
      }

      const remembered = this.sessionModels.get(id)
      const state: SessionState = {
        consumedEvents: lastSeq,
        provider: remembered?.provider,
        model: remembered?.model,
      }

      // 增量场景下若当前 state 缺失 model，从完整事件列表中快速前向探查
      if (!state.model && events.length > 0) {
        for (let i = 0; i < events.length; i++) {
          const ev = events[i]
          if (ev?.type === 'request/context') {
            state.provider = ev.data.provider
            state.model = ev.data.model
            if (state.model) break
          } else if (ev?.type === 'request/header') {
            state.provider = ev.data.header.config.provider
            state.model = ev.data.header.config.model
            if (state.model) break
          }
        }
        if (state.model) {
          this.sessionModels.set(id, { provider: state.provider, model: state.model })
        }
      }

      for (let i = lastSeq; i < events.length; i++) {
        // Session construction ensures non-null contiguous events
        // oxlint-disable-next-line typescript/no-non-null-assertion
        this._foldEvent(id, state, events[i]!)
        state.consumedEvents += 1
      }
    }
  }

  /** Fold one event into route state and aggregate records. */
  private _foldEvent(session: SessionId, state: SessionState, event: SessionEvent): void {
    switch (event.type) {
      case 'request/header': {
        const config = event.data.header.config
        state.provider = config.provider
        state.model = config.model
        if (state.model) {
          this.sessionModels.set(session, { provider: state.provider, model: state.model })
        }
        break
      }
      case 'request/context':
        state.provider = event.data.provider
        state.model = event.data.model
        if (state.model) {
          this.sessionModels.set(session, { provider: state.provider, model: state.model })
        }
        break
      case 'assistant/message': {
        // Route snapshots are change-only; count completed chat calls here.
        const callId = `${event.data.turn ?? 0}:${event.data.step ?? 0}`
        this._recordRequest(session, state, event.time, callId)
        if (event.data.usage !== undefined) {
          this._recordUsage(session, state, event.time, callId, event.data.usage)
        }
        break
      }
      case 'assistant/attempt': {
        const stream = event.data.stream
        let lastUsage: TokenUsage | undefined
        for (let i = stream.length - 1; i >= 0; i--) {
          const item = stream[i]
          if (item?.type === 'chunk' && item.chunk.type === 'usage') {
            lastUsage = item.chunk.usage
            break
          }
        }
        if (lastUsage !== undefined && hasPositiveTokens(lastUsage)) {
          const callId = `attempt:${event.seq}`
          this._recordRequest(session, state, event.time, callId)
          this._recordUsage(session, state, event.time, callId, lastUsage)
        }
        break
      }
      case 'session/title':
        this.titles.set(session, event.data.title)
        break
      default: {
        // Optional Host plugins augment SessionEvent.
        const rawEvent = event as unknown as {
          type: string
          data?: {
            turn?: number
            step?: number
            chunk?: { type?: string; usage?: TokenUsage }
            llmStreamCall?: boolean
            provider?: string
            model?: string
            usage?: TokenUsage
            sessionId?: unknown
            id?: unknown
            request?: { provider?: unknown; model?: unknown; purpose?: unknown }
            report?: { id?: unknown; source?: unknown }
          }
        }
        if (rawEvent.type === 'plugin:timeline/request') {
          const data = rawEvent.data
          // A fork inherits the original session's Timeline events, not its calls.
          if (data?.sessionId !== undefined && data.sessionId !== session) break
          if (typeof data?.id !== 'string' || data.request?.purpose !== 'timeline-report'
            || typeof data.request.provider !== 'string' || !data.request.provider
            || typeof data.request.model !== 'string' || !data.request.model) break
          let dispatches = this.timelineDispatches.get(session)
          if (dispatches === undefined) {
            dispatches = new Map()
            this.timelineDispatches.set(session, dispatches)
          }
          dispatches.set(data.id, { provider: data.request.provider, model: data.request.model, start: event.time })
        } else if (rawEvent.type === 'plugin:timeline/report') {
          if (rawEvent.data?.sessionId !== undefined && rawEvent.data.sessionId !== session) break
          const report = rawEvent.data?.report
          if (report?.source !== 'model' || typeof report.id !== 'string') break
          const dispatches = this.timelineDispatches.get(session)
          const dispatch = dispatches?.get(report.id)
          if (dispatch === undefined || dispatch.start > event.time) break
          dispatches?.delete(report.id)
          let completions = this.timelineCompletions.get(session)
          if (completions === undefined) {
            completions = new Map()
            this.timelineCompletions.set(session, completions)
          }
          completions.set(report.id, { ...dispatch, end: event.time })
        } else if (rawEvent.type === 'assistant/chunk' && rawEvent.data?.chunk?.type === 'usage' && rawEvent.data.chunk.usage) {
          const callId = `${rawEvent.data.turn ?? 0}:${rawEvent.data.step ?? 0}`
          this._recordUsage(session, state, event.time, callId, rawEvent.data.chunk.usage)
        } else if (rawEvent.type === 'compaction/summary' && rawEvent.data?.llmStreamCall === true) {
          // A marked summary represents one LLM call, independent of chat steps.
          const callId = `compaction:${event.seq}`
          const { provider, model, usage } = rawEvent.data
          const route = { provider, model }
          this._recordRequest(session, route, event.time, callId)
          if (usage !== undefined) this._recordUsage(session, route, event.time, callId, usage)
        }
        break
      }
    }
  }

  /** Match the last dispatched attempt of each saved report to at most one observed completion. */
  private *_missingTimelineRequests(): Iterable<RequestRecord> {
    for (const [sessionId, reports] of this.timelineCompletions) {
      const captured = [...(this.timelineCaptures.get(sessionId)?.values() ?? [])].sort((a, b) => b.time - a.time)
      const used = new Set<string>()
      for (const report of reports.values()) {
        // The host saves the report only after consuming the stream. Reconcile
        // against this request window, not the current conversation's route.
        const match = captured.find(record =>
          record.time >= report.start && record.time <= report.end
          && record.provider === report.provider && record.model === report.model
          && record.finishedNormally !== false && !used.has(record.id),
        )
        if (match !== undefined) used.add(match.id)
        else yield { sessionId, time: report.end, provider: report.provider, model: report.model, missingTimelineUsage: true }
      }
    }
  }

  /** Load persisted auxiliary LLM calls if the file exists and has changed. */
  private _loadPersistedAuxiliary(): void {
    try {
      const file = getAuxiliaryStoragePath()
      if (!existsSync(file)) return
      const st = statSync(file)
      const rev = `${Math.floor(st.mtimeMs)}-${st.size}`
      if (this.auxiliaryFileRevision === rev) return
      const raw = readFileSync(file, 'utf8')
      for (const line of raw.split('\n')) {
        const record = parsePersistedAuxiliaryLine(line)
        if (record !== undefined) {
          this._ingestAuxiliaryRecord(record)
        }
      }
      this.auxiliaryFileRevision = rev
    } catch {
      // Corrupt or missing auxiliary file must not break startup or rehydration.
    }
  }

  /** Record one auxiliary LLM call into in-memory analytics idempotently. */
  private _ingestAuxiliaryRecord(record: AuxiliaryUsageRecord): void {
    const callId = `aux:${record.id}`
    const route = { provider: record.provider, model: record.model }
    const timeline = record.purpose === 'timeline-report'
    if (timeline) {
      let captures = this.timelineCaptures.get(record.sessionId)
      if (captures === undefined) {
        captures = new Map()
        this.timelineCaptures.set(record.sessionId, captures)
      }
      captures.set(record.id, record)
    }
    const missingTimelineUsage = timeline && (record.usage === undefined || !hasPositiveTokens(record.usage))
    this._recordRequest(record.sessionId, route, record.time, callId, missingTimelineUsage)
    if (record.usage !== undefined && !missingTimelineUsage) {
      this._recordUsage(record.sessionId, route, record.time, callId, record.usage)
    }
  }

  /** Observe an auxiliary LLM stream, passthrough chunks, and record usage on completion. */
  private async *_observeAuxiliaryStream(
    options: GenerateOptions,
    stream: AsyncIterable<StreamChunk>,
    purpose: string,
  ): AsyncIterable<StreamChunk> {
    let lastUsage: TokenUsage | undefined
    let finishedNormally = false
    try {
      for await (const chunk of stream) {
        if (chunk.type === 'usage') {
          const sample = sanitizeUsage(chunk.usage)
          if (sample !== undefined && (lastUsage === undefined || hasPositiveTokens(sample))) lastUsage = sample
        } else if (chunk.type === 'finish' && chunk.reason.kind !== 'error' && chunk.reason.kind !== 'aborted') {
          finishedNormally = true
        }
        yield chunk
      }
    } finally {
      try {
        if (finishedNormally || (lastUsage !== undefined && hasPositiveTokens(lastUsage))) {
          const time = Date.now()
          const record: AuxiliaryUsageRecord = {
            id: `${time}-${randomUUID()}`,
            sessionId: (options.sessionId ?? ('auxiliary' as SessionId)),
            time,
            provider: options.provider,
            model: options.model,
            purpose,
            ...(purpose === 'timeline-report' ? { finishedNormally } : {}),
            ...(lastUsage !== undefined ? { usage: lastUsage } : {}),
          }
          this._ingestAuxiliaryRecord(record)
          try {
            appendPersistedAuxiliary(record)
            // Update revision so the next _rehydrate doesn't redundantly re-read what we just wrote.
            const st = statSync(getAuxiliaryStoragePath())
            this.auxiliaryFileRevision = `${Math.floor(st.mtimeMs)}-${st.size}`
          } catch {
            if (!this.auxiliaryWriteWarning) {
              this.auxiliaryWriteWarning = true
              this.ctx.logger.warn('token usage stats: auxiliary usage could not be saved; it may be missing after restart')
            }
          }
        }
      } catch {
        // Analytics errors must never disrupt an LLM stream.
      }
    }
  }

  /** Record one provider usage sample, replacing any earlier sample for that call. */
  private _recordUsage(
    sessionId: SessionId,
    route: Pick<SessionState, 'provider' | 'model'>,
    time: number,
    callId: string,
    usage: TokenUsage,
  ): void {
    const key = `${sessionId}:${callId}`
    const record: UsageRecord = {
      sessionId,
      time,
      provider: route.provider ?? 'unknown',
      model: route.model ?? 'unknown',
      usage,
    }
    const existingIndex = this.usageByCall.get(key)
    if (existingIndex !== undefined) {
      this.usageRecords[existingIndex] = record
    } else {
      this.usageByCall.set(key, this.usageRecords.length)
      this.usageRecords.push(record)
    }
  }

  /** Record one dispatched request for count bucketing, replacing any earlier record for that call. */
  private _recordRequest(
    sessionId: SessionId,
    route: Pick<SessionState, 'provider' | 'model'>,
    time: number,
    callId: string,
    missingTimelineUsage = false,
  ): void {
    const key = `${sessionId}:${callId}`
    const record: RequestRecord = {
      sessionId,
      time,
      provider: route.provider ?? 'unknown',
      model: route.model ?? 'unknown',
      ...(missingTimelineUsage ? { missingTimelineUsage } : {}),
    }
    const existingIndex = this.requestByCall.get(key)
    if (existingIndex !== undefined) {
      this.requestRecords[existingIndex] = record
    } else {
      this.requestByCall.set(key, this.requestRecords.length)
      this.requestRecords.push(record)
    }
  }

  /**
   * True during configured peak intervals.
   * Weekends (Beijing Saturday/Sunday) are off-peak when weekendOffpeak is true.
   * Beijing time is fixed UTC+8, so reading UTC fields of a +8-shifted epoch
   * yields the Beijing wall-clock date, hour, and minute.
   * @param time - the usage record's time (Unix ms).
   */
  private _isPeak(time: number): boolean {
    const beijing = new Date(time + 8 * 3_600_000)
    const day = beijing.getUTCDay()
    if (this.config.peakSchedule.weekendOffpeak && (day === 0 || day === 6)) {
      return false
    }
    const minutes = beijing.getUTCHours() * 60 + beijing.getUTCMinutes()
    for (const interval of this.config.peakSchedule.intervals) {
      if (minutes >= interval.startMinutes && minutes < interval.endMinutes) {
        return true
      }
    }
    return false
  }

  /** Resolve pricing with historical model alias fallback (e.g. deepseek-v4-flash, deepseek-chat -> deepseek-flash). */
  private _resolvePricing(model: string): ModelPricing | undefined {
    const direct = this.config.pricing[model]
    if (direct !== undefined) return direct
    if (
      model === 'deepseek-v4-flash'
      || model === 'deepseek-v4-flash-vision-exp'
      || model === 'deepseek-chat'
      || model === 'deepseek-reasoner'
    ) {
      return this.config.pricing['deepseek-flash']
    }
    return undefined
  }

  /** Price a usage record in its model's currency, without an exchange rate or legacy fallback. */
  private _costFor({ model, usage, time }: UsageRecord): { currency: BillingCurrency; cost: number } | undefined {
    const price = this._resolvePricing(model)
    if (price?.currency === undefined) return undefined
    const tier = price.peak === undefined && price.offpeak === undefined
      ? price
      : this._isPeak(time) ? (price.peak ?? price.offpeak) : (price.offpeak ?? price.peak)
    if (tier === undefined || !Object.keys(tier).some(key => PRICING_KEYS.has(key))) return undefined
    const cost = (
      usage.inputTokens * (tier.uncachedInputPerMillion ?? 0)
      + (usage.cacheReadTokens ?? 0) * (tier.cacheReadPerMillion ?? 0)
      + (usage.cacheWriteTokens ?? 0) * (tier.cacheWritePerMillion ?? 0)
      + usage.outputTokens * (tier.outputPerMillion ?? 0)
    ) / 1_000_000
    return { currency: price.currency, cost }
  }

  /** Aggregate only observed token usage; report requests without usage separately. */
  private _totals(usageRecords: readonly UsageRecord[], requests: readonly RequestRecord[]): UsageTotals {
    const costByCurrency: CostByCurrency = {}
    const totals: Mutable<UsageTotals> = {
      requestCount: requests.length,
      missingTimelineUsageCount: requests.reduce((count, record) => count + (record.missingTimelineUsage ? 1 : 0), 0),
      uncachedInputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      costByCurrency,
      unpricedUsageCount: 0,
    }
    for (const record of usageRecords) {
      totals.uncachedInputTokens += record.usage.inputTokens
      totals.cacheReadTokens += record.usage.cacheReadTokens ?? 0
      totals.cacheWriteTokens += record.usage.cacheWriteTokens ?? 0
      totals.outputTokens += record.usage.outputTokens
      const price = this._costFor(record)
      if (price === undefined) {
        totals.unpricedUsageCount += 1
      } else {
        const { currency, cost } = price
        costByCurrency[currency] = (costByCurrency[currency] ?? 0) + cost
      }
    }
    totals.totalTokens = totals.uncachedInputTokens
      + totals.cacheReadTokens
      + totals.cacheWriteTokens
      + totals.outputTokens
    return totals
  }

  /** Group usage and request records by provider/model pair. */
  private _models(
    usageRecords: readonly UsageRecord[],
    requestRecords: readonly RequestRecord[],
  ): ModelUsage[] {
    const grouped = new Map<string, {
      provider: string
      model: string
      requests: RequestRecord[]
      usageRecords: UsageRecord[]
    }>()
    for (const record of requestRecords) {
      const key = `${record.provider}\u0000${record.model}`
      let group = grouped.get(key)
      if (group === undefined) {
        group = { provider: record.provider, model: record.model, requests: [], usageRecords: [] }
        grouped.set(key, group)
      }
      group.requests.push(record)
    }
    for (const record of usageRecords) {
      const key = `${record.provider}\u0000${record.model}`
      let group = grouped.get(key)
      if (group === undefined) {
        group = { provider: record.provider, model: record.model, requests: [], usageRecords: [] }
        grouped.set(key, group)
      }
      group.usageRecords.push(record)
    }
    return [...grouped.values()].map(group => ({
      provider: group.provider,
      model: group.model,
      totals: this._totals(group.usageRecords, group.requests),
    }))
  }

  /** Bucket filtered records into contiguous UTC hour/day bins. */
  private _series(
    usageRecords: readonly UsageRecord[],
    requestRecords: readonly RequestRecord[],
    from: number | undefined,
    to: number | undefined,
    granularity: 'hour' | 'day',
  ): UsageSeriesPoint[] {
    if (usageRecords.length === 0 && requestRecords.length === 0) return []

    const times = [
      ...usageRecords.map(record => record.time),
      ...requestRecords.map(record => record.time),
    ]
    const minTime = Math.min(...times)
    const maxTime = Math.max(...times)
    const start = from ?? minTime
    const end = to ?? maxTime
    const bucketSize = granularity === 'day' ? 86_400_000 : 3_600_000
    const firstStart = startOfBucket(start, granularity)
    const bucketCount = Math.max(1, Math.floor((end - firstStart) / bucketSize) + 1)
    if (bucketCount > MAX_SERIES_BUCKETS) {
      throw new RangeError(
        `token usage stats: series range spans ${bucketCount} ${granularity} buckets, exceeding the ${MAX_SERIES_BUCKETS} bucket limit (narrow the from/to range or choose a coarser granularity)`,
      )
    }
    const buckets = Array.from({ length: bucketCount }, (_, index) => ({
      startTime: firstStart + index * bucketSize,
      usageRecords: [] as UsageRecord[],
      requests: [] as RequestRecord[],
    }))

    for (const record of usageRecords) {
      const index = Math.min(buckets.length - 1, Math.max(0, Math.floor((record.time - firstStart) / bucketSize)))
      buckets[index]?.usageRecords.push(record)
    }
    for (const record of requestRecords) {
      const index = Math.min(buckets.length - 1, Math.max(0, Math.floor((record.time - firstStart) / bucketSize)))
      const bucket = buckets[index]
      if (bucket !== undefined) {
        bucket.requests.push(record)
      }
    }

    return buckets.map(bucket => {
      const byModel = new Map<string, { model: string; currency: BillingCurrency; cost: number }>()
      for (const record of bucket.usageRecords) {
        const price = this._costFor(record)
        if (price === undefined) continue
        const existing = byModel.get(record.model)
        if (existing === undefined) byModel.set(record.model, { model: record.model, ...price })
        else existing.cost += price.cost
      }
      return {
        startTime: bucket.startTime,
        endTime: bucket.startTime + bucketSize,
        totals: this._totals(bucket.usageRecords, bucket.requests),
        models: [...byModel.values()],
      }
    })
  }

  /** Group by session and rank only within the same currency. */
  private _topSessions(
    usageRecords: readonly UsageRecord[],
    requestRecords: readonly RequestRecord[],
  ): Record<BillingCurrency, SessionUsage[]> {
    const bySession = new Map<SessionId, { usage: UsageRecord[]; requests: RequestRecord[]; last: number }>()
    for (const record of usageRecords) {
      let entry = bySession.get(record.sessionId)
      if (entry === undefined) {
        entry = { usage: [], requests: [], last: 0 }
        bySession.set(record.sessionId, entry)
      }
      entry.usage.push(record)
      if (record.time > entry.last) entry.last = record.time
    }
    for (const record of requestRecords) {
      const entry = bySession.get(record.sessionId)
      if (entry !== undefined) {
        entry.requests.push(record)
        if (record.time > entry.last) entry.last = record.time
      }
    }
    const sessions = [...bySession.entries()].map(([id, entry]) => ({
      id: String(id),
      title: this.titles.get(id) ?? null,
      lastTime: entry.last,
      totals: this._totals(entry.usage, entry.requests),
    }))
    const rank = (currency: BillingCurrency): SessionUsage[] => {
      const amount = (session: SessionUsage) => session.totals.costByCurrency[currency] ?? 0
      return sessions.filter(session => amount(session) > 0)
        .sort((left, right) => amount(right) - amount(left) || right.lastTime - left.lastTime)
        .slice(0, 5)
    }
    return { CNY: rank('CNY'), USD: rank('USD') }
  }
}

export default TokenUsageStats
