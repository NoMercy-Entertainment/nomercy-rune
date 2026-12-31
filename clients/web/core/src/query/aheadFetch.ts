import type { FetchFunction } from '../client.ts';

type Answer = ReturnType<FetchFunction>;

export interface AheadFetch {
  /** Asks a page before it opens; settles when its answer is in, also when that failed. */
  readonly ask: (link: string) => Promise<void>;
  /** The network layer of the pages: a page that was asked ahead takes that answer, once. */
  readonly send: FetchFunction;
}

interface AheadOptions {
  send: FetchFunction;
  now: () => number;
  holdMs: () => number;
}

/** The answers asked for ahead, by page link, for as long as they may be used. */
function heldAnswers({ now, holdMs }: Pick<AheadOptions, 'now' | 'holdMs'>) {
  const asked = new Map<string, { at: number; answer: Answer }>();

  return {
    of: (link: string): Answer | undefined => {
      const one = asked.get(link);

      return one === undefined || now() - one.at > holdMs()
        ? undefined
        : one.answer;
    },
    keep: (link: string, answer: Answer): void => void asked.set(link, { at: now(), answer }),
    drop: (link: string): void => void asked.delete(link),
    clear: (): void => asked.clear(),
  } as const;
}

/** Lets a page start on an answer that was asked for before it opened, so opening it sends no second request. */
export function createAheadFetch(options: AheadOptions) {
  const held = heldAnswers(options);

  const start = (link: string): Answer => {
    const answer = options.send(link, { method: 'GET', headers: {} });

    held.keep(link, answer);

    return answer;
  };

  return {
    ask: async (link) => {
      try {
        await (held.of(link) ?? start(link));
      } catch {
        // The page asks again when it opens, and reports the problem itself.
        held.drop(link);
      }
    },
    send: (url, init) => {
      if (init.method !== 'GET') {
        // An action can change any page, so nothing asked before it may be shown after it.
        held.clear();

        return options.send(url, init);
      }

      const answer = held.of(url);

      held.drop(url);

      return answer ?? options.send(url, init);
    },
  } as const satisfies AheadFetch;
}
