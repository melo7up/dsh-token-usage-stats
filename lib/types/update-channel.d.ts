export declare const PACKAGE_NAME = "dsh-token-usage-stats";
export declare const GITHUB_REPOSITORY = "melo7up/dsh-token-usage-stats";
export declare const UPDATE_CHECK_PATH = "/api/token-usage-stats/github-update";
export type GitHubCheck = {
    status: 'current';
} | {
    status: 'available';
    version: string;
    commit: string;
} | {
    status: 'incompatible';
    version: string;
    range: string;
};
export declare function githubInstallSpec(commit: string): string;
//# sourceMappingURL=update-channel.d.ts.map