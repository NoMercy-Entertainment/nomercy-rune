import { describe, expect, it } from 'vitest';

import type { LogEntry } from '../src/index.ts';
import { createLogHub, createTokenOwner } from '../src/index.ts';

function provider(start: string | undefined, next: string | undefined, refreshes: boolean) {
  let token = start;
  let calls = 0;

  return {
    calls: () => calls,
    accessToken: () => token,
    refresh: async () => {
      calls += 1;
      await Promise.resolve();

      if (refreshes) {
        token = next;
      }

      return refreshes;
    },
  };
}

function logInto(entries: LogEntry[]) {
  return createLogHub({
    sinks: [(entry) => entries.push(entry)],
    threshold: () => 'debug',
    deviceId: () => 'd',
    now: () => 0,
  }).logger('tokens');
}

describe('the one token owner', () => {
  it('gives the current bearer', () => {
    const owner = createTokenOwner(provider('old', 'new', true), logInto([]));

    expect(owner.bearer()).toBe('old');
  });

  it('refreshes once for many requests that met the same stale token', async () => {
    const tokens = provider('old', 'new', true);
    const owner = createTokenOwner(tokens, logInto([]));

    const answers = await Promise.all([owner.refreshedAfter('old'), owner.refreshedAfter('old'), owner.refreshedAfter('old')]);

    expect(answers).toEqual(['new', 'new', 'new']);
    expect(tokens.calls()).toBe(1);
  });

  it('gives the token another request already refreshed, without a new refresh', async () => {
    const tokens = provider('new', 'newer', true);
    const owner = createTokenOwner(tokens, logInto([]));

    expect(await owner.refreshedAfter('old')).toBe('new');
    expect(tokens.calls()).toBe(0);
  });

  it('gives nothing when the refresh fails, and logs no token', async () => {
    const entries: LogEntry[] = [];
    const owner = createTokenOwner(provider('old', 'new', false), logInto(entries));

    expect(await owner.refreshedAfter('old')).toBeUndefined();
    expect(JSON.stringify(entries)).not.toContain('old');
  });

  it('treats a refresh that throws as a failed refresh', async () => {
    const owner = createTokenOwner({ accessToken: () => 'old', refresh: () => Promise.reject(new Error('offline')) }, logInto([]));

    expect(await owner.refreshedAfter('old')).toBeUndefined();
  });
});
