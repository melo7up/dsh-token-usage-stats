export interface OfficialUsageDay {
    date: string;
    models: Array<{
        model: string;
        requests: number;
        tokens: number;
        costCny: number;
    }>;
    search: {
        calls: number;
        costCny: number;
    };
}
/** Read a local official CNY overview, without inferring any per-session usage. */
export declare function readOfficialUsage(path: string): OfficialUsageDay | undefined;
//# sourceMappingURL=official-usage.d.ts.map