import type { LoadState, LogEntry, RealtimeLink, Transport } from '@nomercy-entertainment/rune';
import { createLogHub, runeErrorOf } from '@nomercy-entertainment/rune';
import { describe, expect, it } from 'vitest';

import {
  createRuneProblems,
  reportedLoad,
  reportingLink,
  reportingTransport,
  sendBlocksWith,
} from '../src/index.ts';

function setup() {
  const entries: LogEntry[] = [];
  const log = createLogHub({
    sinks: [(entry) => entries.push(entry)],
    threshold: () => 'debug',
    deviceId: () => 'd',
    now: () => 0,
  }).logger('problems');

  const requests: { url: string; body: unknown }[] = [];
  const send = sendBlocksWith(async (url, { body }) => {
    requests.push({ url, body: JSON.parse(body ?? '') });

    throw new Error('the server is away');
  }, log);

  return {
    entries,
    requests,
    problems: createRuneProblems(log, send),
  };
}

const request = {
  method: 'GET',
  url: '/pages/home?token=secret',
  body: undefined,
  headers: {},
};

describe('one problem surface for the new pages', () => {
  it('turns a 503 answer into a typed server error, keeps it as the latest and logs it as an error', async () => {
    const { entries, problems } = setup();
    const transport: Transport = async () => ({ status: 503, json: { title: 'Busy', traceId: 't-1' } });

    await reportingTransport(transport, problems)(request);

    expect(problems.latest.value).toMatchObject({
      code: 'rune:server/failed',
      severity: 'error',
      source: 'http',
      status: 503,
      traceId: 't-1',
      where: '/pages/home',
    });

    expect(entries[0]).toMatchObject({ level: 'error', message: 'problem: Busy' });
    expect(JSON.stringify(entries)).not.toContain('secret');
  });

  it('reports a failed background load at its address and still throws it', async () => {
    const { problems } = setup();
    const load = (): Promise<string[]> => Promise.reject(new Error('devices: 503'));

    await expect(reportedLoad(load, problems, '/api/v1/devices')).rejects.toThrow('devices: 503');

    expect(problems.latest.value).toMatchObject({
      code: 'rune:network/unreachable',
      source: 'network',
      where: '/api/v1/devices',
    });
  });

  it('reports a missing answer as a network warning and still throws it', async () => {
    const { problems } = setup();

    const transport: Transport = async () => {
      throw new TypeError('Failed to fetch');
    };

    await expect(reportingTransport(transport, problems)(request)).rejects.toThrow('Failed to fetch');

    expect(problems.latest.value).toMatchObject({
      code: 'rune:network/unreachable',
      severity: 'warning',
      source: 'network',
    });
  });

  it('leaves a good answer alone', async () => {
    const { problems } = setup();

    await reportingTransport(async () => ({ status: 200, json: {} }), problems)(request);

    expect(problems.latest.value).toBeUndefined();
  });

  it('reports a failed /realtime call as info and lets the error reach the engine', async () => {
    const { problems } = setup();
    const link = {
      invoke: () => Promise.reject(new Error('closed')),
      onMessage: () => {},
      onState: () => {},
    } as const satisfies RealtimeLink;

    await expect(reportingLink(link, problems).invoke('Join', '[]')).rejects.toThrow('closed');

    expect(problems.latest.value).toMatchObject({
      code: 'rune:realtime/call-failed',
      severity: 'info',
      where: 'Join',
    });
  });

  it('reports each failed slot once until it loads again', () => {
    const { entries, problems } = setup();
    const failed: LoadState = {
      status: 'failed',
      message: 'gone',
      retry: () => {},
    };

    problems.reportSlots({ '/slots/a': failed });
    problems.reportSlots({ '/slots/a': failed });
    problems.reportSlots({ '/slots/a': { status: 'ready' } });
    problems.reportSlots({ '/slots/a': failed });

    expect(entries).toHaveLength(2);

    expect(problems.latest.value).toMatchObject({
      code: 'rune:slot/failed',
      severity: 'error',
      where: '/slots/a',
    });
  });

  it('logs and sends a wrong block once per page with its code and its place, and shows the viewer no message', async () => {
    const { entries, requests, problems } = setup();
    const wrong = [{
      kind: 'badField',
      path: 'page.slots[0]',
      message: 'is a number, not a string',
    }];
    const report = {
      code: 'badField',
      page: 'home',
      where: 'page.slots[0]',
      message: 'is a number, not a string',
    };

    problems.reportBlocks('home', wrong);
    problems.reportBlocks('home', wrong);
    problems.reportBlocks('libraries', wrong);
    // A send that fails is a quiet line in the log.
    await Promise.resolve();

    const warned = entries.filter(({ level }) => level === 'warn').map(({ fields }) => fields);

    expect(warned.map((fields) => fields.page)).toEqual(['home', 'libraries']);
    expect(warned[0]).toMatchObject({ code: 'badField', where: 'page.slots[0]' });

    expect(requests).toEqual([
      { url: '/frame/problems', body: [report] },
      { url: '/frame/problems', body: [{ ...report, page: 'libraries' }] },
    ]);

    expect(problems.latest.value).toBeUndefined();
  });

  it('logs and sends an icon the app does not have once, by its name', async () => {
    const { entries, requests, problems } = setup();

    problems.reportIcon('spaceRocket');
    problems.reportIcon('spaceRocket');
    await Promise.resolve();

    const warned = entries.filter(({ level }) => level === 'warn').map(({ fields }) => fields);

    expect(warned).toHaveLength(1);
    expect(warned[0]).toMatchObject({ code: 'unknownIcon', where: 'spaceRocket' });

    expect(requests).toEqual([{
      url: '/frame/problems',
      body: [{
        code: 'unknownIcon',
        page: '',
        where: 'spaceRocket',
        message: 'the app has no icon named spaceRocket',
      }],
    }]);
  });
});

describe('the typed error of a problem', () => {
  it.each([
    [401, 'rune:auth/unauthorized', 'warning'],
    [403, 'rune:auth/forbidden', 'warning'],
    [404, 'rune:http/not-found', 'warning'],
    [422, 'rune:http/refused', 'warning'],
    [500, 'rune:server/failed', 'error'],
  ])('status %i is %s at %s', (status, code, severity) => {
    const error = runeErrorOf('http', {
      status,
      title: 't',
      type: 'about:blank',
      errors: [],
    }, '/x');

    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe(code);
    expect(error.severity).toBe(severity);
  });
});
