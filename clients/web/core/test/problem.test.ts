// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { describe, expect, it } from 'vitest';
import {
  createRuneClient,
  fetchTransport,
  fieldErrors,
  readProblem,
  type ActionData,
  type FetchFunction,
  type RuneJson,
} from '../src/index.ts';
import { isRecord } from '../src/json.ts';
import { createFakeClock, createFakeServer } from './fake.ts';
import { readAnswerFile, referenceContract } from './support.ts';

// Every error is RFC 9457 problem details. The saved answers hold the three forms a client meets:
// Rune's own (the list form of errors), a host framework's validation problem (the object form), and one that is no problem.
const EMPTY_NAME = 'shop.lists.create.empty-name.answer.json';
const CONFLICT = 'host.conflict.json';
const VALIDATION = 'host.validation.json';
const NOT_A_PROBLEM = 'host.not-a-problem.json';

const saved = (file: string): Readonly<Record<string, RuneJson>> => {
  const json = readAnswerFile(file);

  if (!isRecord(json))
    throw new Error(`${file} is not an object`);

  return json;
};

const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 100; turn += 1) {
    await Promise.resolve();
  }
};

const WRITE: ActionData = {
  kind: 'request',
  target: '/lists',
  method: 'POST',
};

function setup() {
  const server = createFakeServer();
  const client = createRuneClient({
    transport: server.transport,
    contract: referenceContract(),
    clock: createFakeClock(),
  });

  return { server, client };
}

describe('problem details (RFC 9457)', () => {
  it('problem.type: a type is kept as sent, and an absent type is about:blank', () => {
    expect(readProblem(readAnswerFile(CONFLICT), 409).type).toBe(saved(CONFLICT).type);
    expect(saved(EMPTY_NAME).type).toBeUndefined();
    expect(readProblem(readAnswerFile(EMPTY_NAME), 422).type).toBe('about:blank');
  });

  it('problem.title: the title is the text of the server', () => {
    expect(readProblem(readAnswerFile(CONFLICT), 409).title).toBe(saved(CONFLICT).title);
    expect(readProblem({ detail: 'only a detail' }, 418).title).toBe('the server answered 418');
  });

  it('problem.detail: the detail is the text of the server, and a detail that is no string is ignored', () => {
    expect(readProblem(readAnswerFile(EMPTY_NAME), 422).detail).toBe('The list was not created');
    expect(readProblem({ detail: 7 }, 422).detail).toBeUndefined();
  });

  it('problem.instance: the instance is kept', () => {
    expect(readProblem(readAnswerFile(EMPTY_NAME), 422).instance).toBe(saved(EMPTY_NAME).instance);
  });

  it('problem.status: the HTTP status is the status, and a status member of another type is ignored', () => {
    expect(readProblem(readAnswerFile(EMPTY_NAME), 422).status).toBe(422);
    expect(readProblem({ status: 'error', title: 'x' }, 500)).toMatchObject({ status: 500, title: 'x' });
  });

  it('problem.traceId: the trace id is kept, so a view can show it to support', () => {
    expect(readProblem(readAnswerFile(CONFLICT), 409).traceId).toBe(saved(CONFLICT).traceId);
    expect(readProblem(readAnswerFile(CONFLICT), 409).traceId).toBeTypeOf('string');
  });

  it('problem.errors.pointer: the list form gives a detail and a pointer, and the field of a pointer is its name', () => {
    const problem = readProblem(readAnswerFile(EMPTY_NAME), 422);

    expect(problem.errors).toEqual([{ detail: 'Give the list a name', pointer: '#/name' }]);
    expect(fieldErrors(problem)).toEqual({ name: 'Give the list a name' });
    expect(fieldErrors(readProblem({ errors: [{ detail: 'x', pointer: '#/a~1b' }] }, 422))).toEqual({ 'a/b': 'x' });
    expect(fieldErrors(readProblem({ errors: [{ detail: 'x', pointer: '#/profile/color' }] }, 422))).toEqual({});
  });

  it('problem.errors.object: the object form of a host framework gives the same field errors', () => {
    const problem = readProblem(readAnswerFile(VALIDATION), 400);

    expect(problem.errors).toEqual([{ detail: 'Give the list a name', pointer: '#/name' }]);
    const pointerForm = readProblem(readAnswerFile(EMPTY_NAME), 422);

    expect(fieldErrors(problem)).toEqual(fieldErrors(pointerForm));
  });

  it('problem.extension: an unknown extension is ignored, and the known members are still read', async () => {
    const { server, client } = setup();

    expect(saved(CONFLICT).conflictsWith).toBe('list/7');
    const problem = readProblem(readAnswerFile(CONFLICT), 409);

    expect(problem).toMatchObject({ status: 409, title: saved(CONFLICT).title });

    server.serve(CONFLICT);

    const result = await client.run({ ...WRITE, target: '/host/conflict' });

    expect(result.status).toBe('failed');
    expect(result.problem?.title).toBe(saved(CONFLICT).title);
    expect(client.store.getSnapshot().problems).toEqual([]);
  });

  it('problem.unreadable: a failed answer that is no problem details gives a problem from the status alone, and never throws', async () => {
    const fromStatus = {
      status: 502,
      title: 'the server answered 502',
      type: 'about:blank',
      errors: [],
    };

    expect(readProblem(readAnswerFile(NOT_A_PROBLEM), 502)).toEqual(fromStatus);
    expect(readProblem('<html><body>Bad Gateway</body></html>', 502)).toEqual(fromStatus);
    expect(readProblem(null, 502)).toEqual(fromStatus);
    expect(readProblem([1, 2], 502)).toEqual(fromStatus);

    const html: FetchFunction = async () => ({ status: 502, text: async () => '<html><body>Bad Gateway</body></html>' });
    const { json } = await fetchTransport(html, 'https://server.test')({
      method: 'GET',
      url: '/x',
      body: undefined,
      headers: {},
    });

    expect(readProblem(json, 502)).toEqual(fromStatus);
  });
});

describe('the client reads the problem on every failed request', () => {
  it('a failed page marks the page failed with the title, the detail and the trace id, and keeps retry', async () => {
    const { server, client } = setup();

    server.serve(CONFLICT);
    server.serveJson('GET', '/test', 409, readAnswerFile(CONFLICT));
    await client.open('/test');

    const state = client.store.getSnapshot().state;

    expect(state).toMatchObject({
      status: 'failed',
      message: saved(CONFLICT).title,
      httpStatus: 409,
      detail: saved(CONFLICT).detail,
      traceId: saved(CONFLICT).traceId,
    });

    expect(state.status === 'failed' && typeof state.retry === 'function').toBe(true);
  });

  it('a failed slot is marked the same way, for a 4xx and for a 5xx', async () => {
    const { server, client } = setup();

    server.serveJson('GET', '/test', 200, {
      key: ['t'],
      slots: [{
        key: ['t', 'a'],
        link: '/a',
        update: [{ when: 'pageLoad' }],
        components: [],
      }],
    });

    await client.open('/test');

    server.serveJson('GET', '/a', 503, {
      title: 'Down for a moment',
      detail: 'Try again soon',
      traceId: 'trace-1',
    });

    await client.shown();
    await settle();

    expect(client.store.getSnapshot().slots['/a']).toMatchObject({
      status: 'failed',
      message: 'Down for a moment',
      detail: 'Try again soon',
      traceId: 'trace-1',
    });

    server.serveJson('GET', '/a', 404, { title: 'Not Found' });
    await client.shown();

    expect(client.store.getSnapshot().slots['/a']).toMatchObject({
      status: 'failed',
      message: 'Not Found',
      httpStatus: 404,
    });
  });

  it('a failed write gives status failed and the problem, with the errors of the fields', async () => {
    const { server, client } = setup();

    server.serve(EMPTY_NAME);

    const result = await client.run(WRITE);

    expect(result.status).toBe('failed');
    expect(result.problem?.status).toBe(422);
    expect(result.problem?.errors).toEqual([{ detail: 'Give the list a name', pointer: '#/name' }]);
    expect(fieldErrors(result.problem)).toEqual({ name: 'Give the list a name' });
  });

  it('a status of 500 or more is read like a 4xx, and a failed write with an HTML body still has a problem', async () => {
    const { server, client } = setup();

    server.serveJson('POST', '/lists', 503, '<html>Service Unavailable</html>');

    const result = await client.run(WRITE);

    expect(result.status).toBe('failed');
    expect(result.problem).toMatchObject({ status: 503, title: 'the server answered 503' });
  });

  it('a network failure has its own message and no problem', async () => {
    const { server, client } = setup();

    server.rejectAll('POST', '/lists', 'offline');

    const result = await client.run(WRITE);

    expect(result).toEqual({ status: 'failed', message: 'offline' });
  });
});
