import type { TokenOwner } from '../auth/tokenOwner.ts';
import type { FetchFunction } from '../client.ts';

const UNAUTHORIZED = 401;

type FetchInit = Parameters<FetchFunction>[1] & { signal?: AbortSignal };
type ServerFetch = (url: string, init: FetchInit) => ReturnType<FetchFunction>;

export interface ServerFetchOptions {
  /** The open server's base address, read at request time so it can be swapped. */
  readonly baseUrl: () => string | undefined;
  /** The display language: the server writes its own words in it. */
  readonly language: () => string;
  readonly tokens: TokenOwner;
  readonly send: ServerFetch;
}

/** The network layer of the new pages: joins the base, asks the token owner, retries once after a refused token. */
export function createServerFetch(options: ServerFetchOptions): ServerFetch {
  const sendWith = (url: string, init: FetchInit, bearer: string | undefined) => options.send(url, {
    ...init,
    headers: {
      ...init.headers,
      Accept: 'application/json',
      'Accept-Language': options.language(),
      ...(bearer === undefined || bearer === ''
        ? {}
        : { Authorization: `Bearer ${bearer}` }),
    },
  });

  return async (link, init) => {
    const base = options.baseUrl();

    if (base === undefined || base === '')
      throw new Error('no server');

    const url = `${base.replace(/\/+$/, '')}${link}`;
    const bearer = options.tokens.bearer();
    const first = await sendWith(url, init, bearer);

    if (first.status !== UNAUTHORIZED)
      return first;

    const fresh = await options.tokens.refreshedAfter(bearer);

    return fresh === undefined
      ? first
      : sendWith(url, init, fresh);
  };
}

/** Includes headers, token refresh and the response body in one deadline. */
export function withReadTimeout(
  send: ServerFetch,
  timeoutOf: (link: string) => number | undefined,
): FetchFunction {
  return async (link, init) => {
    const timeoutMs = init.method === 'GET'
      ? timeoutOf(link)
      : undefined;

    if (timeoutMs === undefined)
      return send(link, init);

    const controller = new AbortController();
    const error = new DOMException('', 'TimeoutError');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(error);
        controller.abort(error);
      }, timeoutMs);
    });

    const read = async () => {
      const response = await send(link, { ...init, signal: controller.signal });
      const text = await response.text();

      return { status: response.status, text: async () => text };
    };

    try {
      return await Promise.race([read(), expired]);
    } finally {
      clearTimeout(timer);
    }
  };
}
