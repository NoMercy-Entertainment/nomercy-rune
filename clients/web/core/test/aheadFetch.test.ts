import { describe, expect, it } from 'vitest';

import type { FetchFunction } from '../src/index.ts';
import { createAheadFetch } from '../src/index.ts';

const HOLD_MS = 10_000;
const GET = { method: 'GET', headers: {} } as const;

function network(isUp = true) {
  const sent: string[] = [];
  let now = 0;

  const send: FetchFunction = async (url, init) => {
    sent.push(`${init.method} ${url}`);

    if (!isUp)
      throw new TypeError('Failed to fetch');

    return { status: 200, text: async () => `answer ${sent.length}` };
  };

  const ahead = createAheadFetch({
    send,
    now: () => now,
    holdMs: () => HOLD_MS,
  });

  return {
    ahead,
    sent,
    pass: (ms: number) => void (now += ms),
  };
}

describe('a page asked for ahead', () => {
  it('opens on that answer without a second request, and asks again the next time', async () => {
    const { ahead, sent } = network();

    await ahead.ask('/pages/guide/1');
    const first = await ahead.send('/pages/guide/1', GET);

    expect(await first.text()).toBe('answer 1');
    expect(sent).toEqual(['GET /pages/guide/1']);

    await ahead.send('/pages/guide/1', GET);

    expect(sent).toHaveLength(2);
  });

  it('is asked once, however often the user points at it', async () => {
    const { ahead, sent } = network();

    await Promise.all([ahead.ask('/pages/guide/1'), ahead.ask('/pages/guide/1')]);

    expect(sent).toHaveLength(1);
  });

  it('is asked again when the answer is too old', async () => {
    const { ahead, sent, pass } = network();

    await ahead.ask('/pages/guide/1');
    pass(HOLD_MS + 1);
    await ahead.send('/pages/guide/1', GET);

    expect(sent).toHaveLength(2);
  });

  it('is dropped by an action, which can change any page', async () => {
    const { ahead, sent } = network();

    await ahead.ask('/pages/guide/1');
    await ahead.send('/guide/1/rate', { method: 'POST', headers: {} });
    await ahead.send('/pages/guide/1', GET);

    expect(sent).toEqual(['GET /pages/guide/1', 'POST /guide/1/rate', 'GET /pages/guide/1']);
  });

  it('leaves a failed request to the page itself', async () => {
    const { ahead, sent } = network(false);

    await expect(ahead.ask('/pages/guide/1')).resolves.toBeUndefined();
    await expect(ahead.send('/pages/guide/1', GET)).rejects.toThrow('Failed to fetch');
    expect(sent).toHaveLength(2);
  });
});
