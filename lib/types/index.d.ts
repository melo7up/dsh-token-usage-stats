/**
 * Cross-session token usage, request count, and optional cost analytics, with
 * a self-contained web dashboard served from the same plugin.
 *
 * @module dsh-token-usage-stats
 */
import { Service } from '@deepseek-ai/cordis';
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import type { PricingConfigPayload, TokenUsageStatsConfig, TokenUsageStatsQuery, TokenUsageStatsSnapshot } from './types.ts';
export type * from './types.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        tokenUsageStats: TokenUsageStats;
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
export declare class TokenUsageStats extends Service {
    static inject: string[];
    static Config: z<TokenUsageStatsConfig>;
    private config;
    private readonly usageByCall;
    private readonly usageRecords;
    private readonly requestByCall;
    private readonly requestRecords;
    private readonly timelineDispatches;
    private readonly timelineCompletions;
    private readonly timelineCaptures;
    private readonly states;
    private readonly persistedSeq;
    private readonly persistedRevisions;
    /** Latest folded `session/title` text per session (last-wins). */
    private readonly titles;
    /** Persistent map from sessionId to last detected model/provider. */
    private readonly sessionModels;
    private persistence;
    private auxiliaryFileRevision;
    private auxiliaryWriteWarning;
    private lastRehydrateTime;
    private rehydrating;
    private firstRehydratePromise;
    private isFirstRehydrated;
    /** Trigger non-blocking background rehydration throttled to at most once per 4 seconds. */
    private _scheduleRehydrate;
    constructor(ctx: Context, config?: TokenUsageStatsConfig);
    /** Return the currently effective pricing settings and schedule. */
    getPricingConfig(): PricingConfigPayload;
    /** Persist validated pricing rules before applying them in memory. */
    updatePricingConfig(payload: PricingConfigPayload): void;
    /**
     * Return a detached immutable analytics snapshot.
     * @param query - optional time/model/granularity filters.
     * @returns aggregate totals, per-model totals, and time-bucketed series.
     * @throws RangeError when the filtered series range would exceed the
     *   {@link MAX_SERIES_BUCKETS} bucket cap (an explicit from/to spanning too
     *   wide, or records so far apart they imply more buckets than the cap).
     */
    snapshot(query?: TokenUsageStatsQuery): TokenUsageStatsSnapshot;
    /** Catch one session's fold up to the current durable tail. */
    private _sync;
    /**
     * Directly read and parse session events from a specific log file,
     * handling concatenated Zstandard frames and plain JSONL.
     */
    private _readEventsFromFile;
    /**
     * Discover all stored sessions across all workspace project directories and all
     * format generations (session.jsonl.zstd, session.v1.jsonl, session.v2.jsonl.zstd, etc.).
     */
    private _discoverAllPersistedSessions;
    /**
     * Replay materialized persisted sessions so a process restart keeps the
     * aggregate. Live sessions are skipped: their constructor-time sync already
     * counted the same log, and a persisted session opened later starts its live
     * fold after the replayed seq.
     */
    private _rehydrate;
    /** Fold one event into route state and aggregate records. */
    private _foldEvent;
    /** Match the last dispatched attempt of each saved report to at most one observed completion. */
    private _missingTimelineRequests;
    /** Load persisted auxiliary LLM calls if the file exists and has changed. */
    private _loadPersistedAuxiliary;
    /** Record one auxiliary LLM call into in-memory analytics idempotently. */
    private _ingestAuxiliaryRecord;
    /** Observe an auxiliary LLM stream, passthrough chunks, and record usage on completion. */
    private _observeAuxiliaryStream;
    /** Record one provider usage sample, replacing any earlier sample for that call. */
    private _recordUsage;
    /** Record one dispatched request for count bucketing, replacing any earlier record for that call. */
    private _recordRequest;
    /**
     * True during configured peak intervals.
     * Weekends (Beijing Saturday/Sunday) are off-peak when weekendOffpeak is true.
     * Beijing time is fixed UTC+8, so reading UTC fields of a +8-shifted epoch
     * yields the Beijing wall-clock date, hour, and minute.
     * @param time - the usage record's time (Unix ms).
     */
    private _isPeak;
    /** Resolve pricing with historical model alias fallback (e.g. deepseek-v4-flash, deepseek-chat -> deepseek-flash). */
    private _resolvePricing;
    /** Price a usage record in its model's currency, without an exchange rate or legacy fallback. */
    private _costFor;
    /** Aggregate only observed token usage; report requests without usage separately. */
    private _totals;
    /** Group usage and request records by provider/model pair. */
    private _models;
    /** Bucket filtered records into contiguous UTC hour/day bins. */
    private _series;
    /** Group by session and rank only within the same currency. */
    private _topSessions;
}
export default TokenUsageStats;
//# sourceMappingURL=index.d.ts.map