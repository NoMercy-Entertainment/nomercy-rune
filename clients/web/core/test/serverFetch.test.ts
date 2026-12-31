import { describe, expect, it } from 'vitest';

import { createLogHub, createServerFetch, createTokenOwner } from '../src/index.ts';

interface Call { url: string; headers: Record<string, string> }

const log = createLogHub({
  sinks: [],
  threshold: () => 'off',
  deviceId: () => 'd',
  now: () => 0,
}).logger('http');

function setup(statuses: number[], tokens = { start: 'old', next: 'new' }) {
  let token = tokens.start;
  const calls: Call[] = [];
  const owner = createTokenOwner({
    accessToken: () => token,
    refresh: async () => {
      token = tokens.next;

      return true;
    },
  }, log);
  const serverFetch = createServerFetch({
    baseUrl: () => 'https://192.0.2.10:7626/',
    language: () => 'nl',
    tokens: owner,
    send: async (url, init) => {
      calls.push({ url, headers: init.headers });
      const status = statuses.shift() ?? 200;

      return { status, text: async () => `{"status":${status}}` };
    },
  });

  return { calls, serverFetch };
}

describe('the server fetch of the new pages', () => {
  it('joins the base at request time and asks the token owner for the bearer', async () => {
    const { calls, serverFetch } = setup([200]);

    const answer = await serverFetch('/pages/home', { method: 'GET', headers: { 'Rune-Device': 'screen=tv' } });

    expect(answer.status).toBe(200);

    expect(calls).toEqual([{
      url: 'https://192.0.2.10:7626/pages/home',
      headers: {
        'Rune-Device': 'screen=tv',
        Accept: 'application/json',
        'Accept-Language': 'nl',
        Authorization: 'Bearer old',
      },
    }]);
  });

  it('refreshes once and retries once on 401', async () => {
    const { calls, serverFetch } = setup([401, 200]);

    const answer = await serverFetch('/pages/home', { method: 'GET', headers: {} });

    expect(answer.status).toBe(200);
    expect(calls.map((call) => call.headers.Authorization)).toEqual(['Bearer old', 'Bearer new']);
  });

  it('gives the 401 back when the retry is refused too', async () => {
    const { calls, serverFetch } = setup([401, 401]);

    expect((await serverFetch('/pages/home', { method: 'GET', headers: {} })).status).toBe(401);
    expect(calls).toHaveLength(2);
  });

  it('refuses to send without a server', async () => {
    const serverFetch = createServerFetch({
      baseUrl: () => undefined,
      language: () => 'en',
      tokens: createTokenOwner({ accessToken: () => undefined, refresh: async () => false }, log),
      send: async () => ({ status: 200, text: async () => '' }),
    });

    await expect(serverFetch('/pages/home', { method: 'GET', headers: {} })).rejects.toThrow('no server');
  });
});
