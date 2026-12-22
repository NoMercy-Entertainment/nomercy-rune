// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { describe, expect, it } from 'vitest';
import {
  createRealtime,
  type Envelope,
  type RealtimeLink,
  type RealtimeMethod,
  type RealtimeState,
} from '../src/index.ts';

interface Call {
  readonly method: RealtimeMethod;
  readonly argument: unknown;
}

// A connection the test drives: it records every call and answers what the test tells it to.
function createFakeLink() {
  const calls: Call[] = [];
  const answers = new Map<RealtimeMethod, string>();
  let message: (text: string) => void = () => undefined;
  let state: (next: RealtimeState) => void = () => undefined;

  const link = {
    invoke: (method, argument) => {
      calls.push({ method, argument: JSON.parse(argument) });

      return Promise.resolve(answers.get(method) ?? 'null');
    },
    onMessage: (handler) => {
      message = handler;
    },
    onState: (handler) => {
      state = handler;
    },
  } as const satisfies RealtimeLink;

  return {
    link,
    calls,
    answer: (method: RealtimeMethod, text: string) => answers.set(method, text),
    push: (envelope: Envelope) => message(JSON.stringify(envelope)),
    pushText: (text: string) => message(text),
    goes: async (next: RealtimeState) => {
      state(next);
      await settled();
    },
  };
}

// The fake answers at once, so a reconnect is done after its few awaits: no timer is needed.
const settled = async (): Promise<void> => {
  for (let step = 0; step < 10; step += 1) {
    await Promise.resolve();
  }
};

const like = (version: number): Envelope => ({
  topic: 'room-a',
  event: 'changed',
  payload: { n: version },
  version,
});

describe('one realtime connection', () => {
  it('joins a room at once when it is online, and remembers it', async () => {
    const fake = createFakeLink();
    const realtime = createRealtime(fake.link);

    await fake.goes('online');
    await realtime.join('room-a');

    expect(fake.calls).toEqual([{ method: 'Join', argument: ['room-a'] }]);
    expect(realtime.rooms()).toEqual(['room-a']);
  });

  it('only remembers a room while it is offline, and joins it when the link comes up', async () => {
    const fake = createFakeLink();
    const realtime = createRealtime(fake.link);

    await realtime.join('room-a');
    expect(fake.calls).toEqual([]);

    await fake.goes('online');

    expect(fake.calls).toEqual([{ method: 'Join', argument: ['room-a'] }]);
  });

  it('gives a room its messages and skips one with an old version', async () => {
    const fake = createFakeLink();
    const realtime = createRealtime(fake.link);
    const seen: Envelope[] = [];

    realtime.on('room-a', (envelope) =>
      seen.push(envelope));

    fake.push(like(2));
    fake.push(like(1));
    fake.push(like(2));
    fake.push(like(3));

    expect(seen.map((envelope) => envelope.version)).toEqual([2, 3]);
  });

  it('ignores a text that is not a message', () => {
    const fake = createFakeLink();
    const realtime = createRealtime(fake.link);
    const seen: Envelope[] = [];

    realtime.on('room-a', (envelope) =>
      seen.push(envelope));

    fake.pushText('not json');
    fake.pushText('{"topic":"room-a"}');

    expect(seen).toEqual([]);
  });

  it('after a dropped link joins every room again in one call, then asks for what it missed', async () => {
    const fake = createFakeLink();
    const realtime = createRealtime(fake.link);
    const seen: Envelope[] = [];

    realtime.on('room-a', (envelope) =>
      seen.push(envelope));

    await fake.goes('online');
    await realtime.join('room-a');
    await realtime.join('room-b');
    fake.push(like(4));
    fake.calls.length = 0;

    await fake.goes('reconnecting');
    fake.answer('Resync', JSON.stringify([{ room: 'room-a', envelopes: [like(5), like(6)] }]));
    await fake.goes('online');

    expect(fake.calls).toEqual([
      { method: 'Join', argument: ['room-a', 'room-b'] },
      { method: 'Resync', argument: { 'room-a': 4 } },
    ]);

    expect(seen.map((envelope) => envelope.version)).toEqual([4, 5, 6]);
  });

  it('asks what it missed in a room the server put it in, without joining that room', async () => {
    const fake = createFakeLink();
    const realtime = createRealtime(fake.link);
    const seen: Envelope[] = [];

    realtime.on('room-a', (envelope) =>
      seen.push(envelope));

    await fake.goes('online');
    fake.push(like(4));

    await fake.goes('reconnecting');
    fake.answer('Resync', JSON.stringify([{ room: 'room-a', reload: true }]));
    await fake.goes('online');
    fake.push(like(1));

    expect(fake.calls).toEqual([{ method: 'Resync', argument: { 'room-a': 4 } }]);
    expect(seen.map((envelope) => envelope.version)).toEqual([4, 1]);
  });

  it('tells a room to load again when the server no longer has what it missed', async () => {
    const fake = createFakeLink();
    const realtime = createRealtime(fake.link);
    const reloaded: string[] = [];

    realtime.onReload('room-a', () =>
      reloaded.push('room-a'));

    await fake.goes('online');
    await realtime.join('room-a');
    fake.push(like(4));

    await fake.goes('reconnecting');
    fake.answer('Resync', JSON.stringify([{ room: 'room-a', reload: true }]));
    await fake.goes('online');

    expect(reloaded).toEqual(['room-a']);
  });

  it('does not join a room again after it was left', async () => {
    const fake = createFakeLink();
    const realtime = createRealtime(fake.link);

    await fake.goes('online');
    await realtime.join('room-a');
    await realtime.leave('room-a');
    fake.calls.length = 0;

    await fake.goes('reconnecting');
    await fake.goes('online');

    expect(fake.calls).toEqual([]);
    expect(realtime.rooms()).toEqual([]);
  });

  it('keeps one state the whole app reads', async () => {
    const fake = createFakeLink();
    const realtime = createRealtime(fake.link);
    const states: RealtimeState[] = [];

    realtime.onState((state) => states.push(state));

    expect(realtime.state()).toBe('offline');

    await fake.goes('online');
    await fake.goes('reconnecting');

    expect(realtime.state()).toBe('reconnecting');
    expect(states).toEqual(['online', 'reconnecting']);
  });

  it('answers a command with the server reply: accepted, or refused with its problem', async () => {
    const fake = createFakeLink();
    const realtime = createRealtime(fake.link);

    await fake.goes('online');

    fake.answer('Send', '{"status":"accepted"}');
    const accepted = await realtime.send({
      topic: 'room-a',
      event: 'seek',
      payload: 12,
    });

    fake.answer('Send', '{"status":"refused","problem":{"status":403,"title":"Not your room"}}');
    const refused = await realtime.send({
      topic: 'room-b',
      event: 'seek',
      payload: 12,
    });

    expect(fake.calls.at(0)).toEqual({ method: 'Send', argument: {
      topic: 'room-a',
      event: 'seek',
      payload: 12,
    } });

    expect(accepted).toEqual({ status: 'accepted' });
    expect(refused.status).toBe('refused');
    expect(refused.status === 'refused' && refused.problem.title).toBe('Not your room');
  });
});
