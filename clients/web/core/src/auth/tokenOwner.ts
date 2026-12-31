import type { Logger } from '../log/logger.ts';

/** The app's sign-in: the token of the moment and a refresh that says whether it worked. */
export interface TokenProvider {
  accessToken: () => string | undefined;
  refresh: () => Promise<boolean>;
}

export interface TokenOwner {
  bearer: () => string | undefined;
  /** The token to use after `stale` was refused: one another request already refreshed, or a fresh one. */
  refreshedAfter: (stale: string | undefined) => Promise<string | undefined>;
}

/**
 * The one owner of the access token for the new pages. HTTP, /realtime and pictures ask it;
 * requests that meet the same stale token share one refresh, and no token reaches a log.
 */
export function createTokenOwner(provider: TokenProvider, log: Logger) {
  let refreshing: Promise<string | undefined> | undefined;

  const refresh = async (): Promise<string | undefined> => {
    const ok = await provider.refresh().catch(() => false);

    log.info('refresh', { ok });

    return ok
      ? provider.accessToken()
      : undefined;
  };

  return {
    bearer: () => provider.accessToken(),
    refreshedAfter: (stale) => {
      const current = provider.accessToken();

      if (current !== undefined && current !== '' && current !== stale)
        return Promise.resolve(current);

      refreshing ??= refresh().finally(() => {
        refreshing = undefined;
      });

      return refreshing;
    },
  } as const satisfies TokenOwner;
}
