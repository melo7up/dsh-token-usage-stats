/**
 * Public configuration and analytics vocabulary for cross-session token usage
 * statistics.
 *
 * @module @deepseek-ai/dsh-token-usage-stats/types
 */
import type { OfficialUsageDay } from './official-usage.ts';
/** Native currency for all the prices in a model's rule. */
export type BillingCurrency = 'CNY' | 'USD';
/** Amounts are never combined across currencies; a missing key is not zero. */
export type CostByCurrency = Partial<Record<BillingCurrency, number>>;
/** Per-million-token price keys shared by a flat price and each time tier. */
export interface ModelPriceTier {
    /** Per 1,000,000 uncached input tokens. */
    readonly uncachedInputPerMillion?: number;
    /** Per 1,000,000 cache-read input tokens. */
    readonly cacheReadPerMillion?: number;
    /** Per 1,000,000 cache-write input tokens. */
    readonly cacheWritePerMillion?: number;
    /** Per 1,000,000 output tokens. */
    readonly outputPerMillion?: number;
}
/**
 * Per-model price book. Either a flat price applied at every hour, or a
 * peak/off-peak split. Peak hours are Beijing time 09:00-12:00 and
 * 14:00-18:00; every other Beijing hour is off-peak.
 *
 * When either `peak` or `offpeak` is present the model is priced by time of
 * day and the top-level flat keys are ignored; otherwise the top-level keys
 * (the {@link ModelPriceTier} fields directly on this object) apply at any
 * hour.
 */
export interface ModelPricing extends ModelPriceTier {
    /** Currency for the flat price or both tiers. Omit until confirmed to exclude the model from costs. */
    readonly currency?: BillingCurrency;
    /** Peak-hour prices (Beijing 09:00-12:00 and 14:00-18:00). */
    readonly peak?: ModelPriceTier;
    /** Off-peak prices (all other Beijing hours). */
    readonly offpeak?: ModelPriceTier;
}
/** One time-of-day interval (inclusive start, exclusive end) in "HH:MM" format. */
export interface PeakInterval {
    readonly start: string;
    readonly end: string;
}
/** Configurable peak/off-peak schedule rules. */
export interface PeakSchedule {
    /** Whether weekends (Saturday and Sunday, Beijing time) are always off-peak. Defaults to true. */
    readonly weekendOffpeak?: boolean | undefined;
    /** List of daily peak intervals in Beijing time. Defaults to 09:00-12:00 and 14:00-18:00. */
    readonly intervals?: readonly PeakInterval[] | undefined;
}
/** Complete pricing settings payload for the API and storage. */
export interface PricingConfigPayload {
    readonly peakSchedule?: PeakSchedule | undefined;
    readonly pricing: Record<string, ModelPricing>;
}
/**
 * Token-usage analytics plugin configuration.
 *
 * `pricing` is optional and keyed by model id. When a model has no pricing
 * entry, that model's cost stays absent rather than being reported as zero.
 */
export interface TokenUsageStatsConfig {
    /** Legacy display label, accepted on load but never used for billing. */
    readonly currency?: string | undefined;
    /** Optional custom peak/off-peak schedule. */
    readonly peakSchedule?: Readonly<PeakSchedule> | undefined;
    /** Optional per-model price book; keys are provider model ids. */
    readonly pricing?: Readonly<Record<string, Readonly<ModelPricing>>> | undefined;
}
/** Aggregate counters for one model, time bucket, or the whole snapshot. */
export interface UsageTotals {
    /** Number of locally observed model calls in scope. */
    readonly requestCount: number;
    /** Timeline calls counted without provider-reported token usage. */
    readonly missingTimelineUsageCount: number;
    /** Provider-reported uncached input tokens. */
    readonly uncachedInputTokens: number;
    /** Provider-reported cache-read input tokens. */
    readonly cacheReadTokens: number;
    /** Provider-reported cache-write input tokens. */
    readonly cacheWriteTokens: number;
    /** Provider-reported output tokens. */
    readonly outputTokens: number;
    /** Sum of the four disjoint token buckets. */
    readonly totalTokens: number;
    /** Subtotals of priced usage, keyed by its native currency. */
    readonly costByCurrency: Readonly<CostByCurrency>;
    /** Usage samples omitted from cost because their model has no price or no confirmed currency. */
    readonly unpricedUsageCount: number;
}
/** One provider/model pair's aggregate usage. */
export interface ModelUsage {
    /** Provider route that served the requests. */
    readonly provider: string;
    /** Provider model id. */
    readonly model: string;
    /** Aggregated counters for this route. */
    readonly totals: UsageTotals;
}
/** One time-bucket aggregate for a chart. */
export interface UsageSeriesPoint {
    /** Bucket start (UTC ms). */
    readonly startTime: number;
    /** Bucket end (exclusive, UTC ms). */
    readonly endTime: number;
    /** Aggregated counters in the bucket. */
    readonly totals: UsageTotals;
    /**
     * Cost by model in this bucket (peak/off-peak aware), used for stacked
     * breakdown charts; empty when no pricing is configured.
     */
    readonly models: readonly {
        model: string;
        currency: BillingCurrency;
        cost: number;
    }[];
}
/** Per-session aggregate for the top-consumers list. */
export interface SessionUsage {
    /** Session id. */
    readonly id: string;
    /** Human session title from the latest `session/title` event, when present. */
    readonly title: string | null;
    /** Last request/usage time (Unix ms) in this session's scope. */
    readonly lastTime: number;
    /** Aggregated counters for this session. */
    readonly totals: UsageTotals;
}
/** Immutable analytics snapshot served by {@link TokenUsageStats}. */
export interface TokenUsageStatsSnapshot {
    /** Imported DeepSeek daily invoice; not part of local filters, totals or rankings. */
    readonly officialUsage?: OfficialUsageDay;
    /** All-scope aggregate counters. */
    readonly totals: UsageTotals;
    /** Per-provider/model aggregate counters. */
    readonly models: readonly ModelUsage[];
    /** Time-bucketed aggregate counters. */
    readonly series: readonly UsageSeriesPoint[];
    /** Up to 5 sessions with a positive cost in each currency, ranked separately. */
    readonly topSessionsByCurrency: Readonly<Record<BillingCurrency, readonly SessionUsage[]>>;
}
/** Filter and bucketing options for {@link TokenUsageStatsService.snapshot}. */
export interface TokenUsageStatsQuery {
    /** Inclusive lower bound (Unix epoch ms). */
    readonly from?: number;
    /** Inclusive upper bound (Unix epoch ms). */
    readonly to?: number;
    /** Restrict to one model id. */
    readonly model?: string;
    /** Series bucket size; defaults to `'hour'`. */
    readonly granularity?: 'hour' | 'day';
}
//# sourceMappingURL=types.d.ts.map