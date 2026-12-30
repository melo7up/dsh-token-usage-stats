import { type GitHubCheck } from './update-channel.ts';
/** Read published stable tags, then verify the manifest at the immutable commit, not at the tag. */
export declare function checkGitHubUpdate(installed: string, compatible: (manifest: object) => Promise<boolean>, request?: typeof fetch): Promise<GitHubCheck>;
/** Ask the installed host's compatibility evaluator; unavailable on hosts without that API. */
export declare function acceptsRunningDsh(manifest: object): Promise<boolean>;
//# sourceMappingURL=github-update.d.ts.map