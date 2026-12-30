/** The subset of DSH's generated pluginManager Remote used by this optional action. */
export type Manager = {
    listBundles(options: {
        names: string[];
    }): Promise<Reply<readonly Bundle[]>>;
    updateBundle(name: string, version: string, options: {
        spec: string;
    }): Promise<Reply<UpdateResult>>;
};
type Reply<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    error?: {
        code?: string;
    };
};
type Bundle = {
    name: string;
    installed: boolean;
    version?: string;
    source?: string;
    update?: string;
};
type Change = {
    application: string;
    error?: {
        code?: string;
    };
};
type UpdateResult = {
    step: string;
    result: Change;
    restore?: Change;
};
export type UpdateOffer = {
    installed: string;
    source: string;
    version: string;
    commit: string;
};
export type Receipt = {
    status: 'applying' | 'updated' | 'restart' | 'restored' | 'restoreRestart' | 'failed' | 'restoreFailed' | 'sourceChanged' | 'notAllowed' | 'updateUnsupported' | 'unknown';
    version: string;
    code?: string;
};
export declare function pinnedSource(manager: Manager, version: string): Promise<string | undefined>;
/** Called only by the confirmation button; recheck the source before asking DSH to mutate anything. */
export declare function applyUpdate(manager: Manager, offer: UpdateOffer): Promise<Receipt>;
/** The window retains the receipt while DSH unloads and reloads the package, not across page reloads. */
export declare function receiptStore(): {
    read: () => Receipt | null;
    write(next: Receipt | null): void;
    subscribe(listener: () => void): () => void;
};
export {};
//# sourceMappingURL=update-operation.d.ts.map