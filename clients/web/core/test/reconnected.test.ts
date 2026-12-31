// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { describe, expect, it, vi } from 'vitest';
import {
  createRealtime,
  onReconnected,
  type RealtimeLink,
  type RealtimeState,
} from '../src/index.ts';

function fakeLink() {
  let state: (next: RealtimeState) => void = () => undefined;

  const link = {
    invoke: () => Promise.resolve('[]'),
    onMessage: () => undefined,
    onState: (handler) => {
      state = handler;
    },
  } as const satisfies RealtimeLink;

  return {
    link,
    go: (next: RealtimeState) => state(next),
  };
}

describe('onReconnected', () => {
  it('calls once for each return to online after a drop', () => {
    const fake = fakeLink();
    const handler = vi.fn();

    onReconnected(createRealtime(fake.link), handler);
    fake.go('online');
    fake.go('reconnecting');
    fake.go('offline');
    fake.go('online');

    expect(handler).toHaveBeenCalledTimes(1);

    fake.go('offline');
    fake.go('online');

    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('stays quiet for the first connect, because the page just loaded', () => {
    const fake = fakeLink();
    const handler = vi.fn();

    onReconnected(createRealtime(fake.link), handler);
    fake.go('offline');
    fake.go('online');

    expect(handler).not.toHaveBeenCalled();
  });

  it('stays quiet for an online state that repeats', () => {
    const fake = fakeLink();
    const handler = vi.fn();

    onReconnected(createRealtime(fake.link), handler);
    fake.go('online');
    fake.go('online');

    expect(handler).not.toHaveBeenCalled();
  });

  it('stops calling after the returned stop', () => {
    const fake = fakeLink();
    const handler = vi.fn();
    const stop = onReconnected(createRealtime(fake.link), handler);

    fake.go('online');
    stop();
    fake.go('offline');
    fake.go('online');

    expect(handler).not.toHaveBeenCalled();
  });
});
