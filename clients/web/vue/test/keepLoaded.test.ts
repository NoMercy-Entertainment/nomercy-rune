import type { Envelope } from '@nomercy-entertainment/rune';
import { describe, expect, it, vi } from 'vitest';
import { shallowRef } from 'vue';

import { keepLoaded } from '../src/index.ts';

const ROOM = 'user:00000000-0000-4000-8000-000000000002';

function room() {
  const listeners: ((envelope: Envelope) => void)[] = [];
  const stop = vi.fn();
  const realtime = {
    on: (topic: string, listener: (envelope: Envelope) => void) => {
      expect(topic).toBe(ROOM);
      listeners.push(listener);

      return stop;
    },
  };

  const say = (event: string): void => {
    for (const listener of listeners) {
      listener({
        topic: ROOM,
        event,
        payload: {},
        version: 1,
      });
    }
  };

  return {
    realtime,
    say,
    stop,
  };
}

describe('keepLoaded', () => {
  it('loads at once, and again on each named event and on no other', async () => {
    const { realtime, say } = room();
    const target = shallowRef<number[]>([]);
    const load = vi.fn(() => Promise.resolve([1, 2]));

    keepLoaded({
      realtime,
      room: ROOM,
      events: ['thing.added', 'thing.removed'],
      load,
      target,
      empty: [],
    });

    await vi.waitFor(() => expect(target.value).toEqual([1, 2]));
    say('thing.added');
    say('thing.removed');
    say('other.event');

    expect(load).toHaveBeenCalledTimes(3);
  });

  it('keeps the last answer when a load fails', async () => {
    const { realtime, say } = room();
    const target = shallowRef<number[]>([]);
    const load = vi.fn(() => Promise.resolve([1]));

    keepLoaded({
      realtime,
      room: ROOM,
      events: ['thing.added'],
      load,
      target,
      empty: [],
    });

    await vi.waitFor(() => expect(target.value).toEqual([1]));

    load.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    say('thing.added');
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));

    expect(target.value).toEqual([1]);
  });

  it('stops following, empties the answer and drops a load that ends after the stop', async () => {
    const { realtime, stop } = room();
    const target = shallowRef<number[]>([]);
    let finish: (value: number[]) => void = () => undefined;
    const load = () => new Promise<number[]>((resolve) => {
      finish = resolve;
    });

    const close = keepLoaded({
      realtime,
      room: ROOM,
      events: [],
      load,
      target,
      empty: [],
    });

    close();
    finish([9]);
    await Promise.resolve();

    expect(stop).toHaveBeenCalledOnce();
    expect(target.value).toEqual([]);
  });
});
