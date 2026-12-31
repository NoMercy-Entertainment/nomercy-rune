// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { createRealtime, REALTIME_TIMINGS } from '@nomercy-entertainment/rune';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import {
  followRealtimeNotice,
  keepRealtimeStable,
  openAfterFrame,
  realtimeNoticeVisible,
  reopenOnLanguage,
} from '../src/index.ts';
import { fakeLink } from '../src/testing.ts';

const GRACE = REALTIME_TIMINGS.noticeGraceMs;

function onlineRealtime() {
  const fake = fakeLink();
  const realtime = createRealtime(fake.link);

  fake.go('online');

  return { fake, realtime };
}

/** The app's wiring: the connection and the stable-live work open only when the server answered /frame. */
function gatedApp() {
  const fake = fakeLink();
  const refresh = vi.fn();
  const gate = openAfterFrame(() => keepRealtimeStable(createRealtime(fake.link), refresh));

  return {
    fake,
    refresh,
    gate,
  };
}

describe('openAfterFrame', () => {
  it('opens nothing while the server has sent no frame (a server without /realtime)', () => {
    const open = vi.fn(() => () => undefined);
    const gate = openAfterFrame(open);

    gate.frameAnswered(undefined);
    gate.frameAnswered(undefined);

    expect(open).not.toHaveBeenCalled();
  });

  it('opens once after the first frame, and not again on later frames', () => {
    const open = vi.fn(() => () => undefined);
    const gate = openAfterFrame(open);

    gate.frameAnswered({});
    gate.frameAnswered({});

    expect(open).toHaveBeenCalledTimes(1);
  });

  it('closes what it opened', () => {
    const close = vi.fn();
    const gate = openAfterFrame(() => close);

    gate.frameAnswered({});
    gate.close();
    gate.close();

    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('the notice of a live connection that stays down', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    realtimeNoticeVisible.value = false;
  });

  afterEach(() => vi.useRealTimers());

  it('shows once the connection stayed down longer than the grace period, and hides when online again', () => {
    const { fake, realtime } = onlineRealtime();

    followRealtimeNotice(realtime);
    fake.go('reconnecting');
    vi.advanceTimersByTime(GRACE - 1);

    expect(realtimeNoticeVisible.value).toBe(false);

    vi.advanceTimersByTime(1);

    expect(realtimeNoticeVisible.value).toBe(true);

    fake.go('online');

    expect(realtimeNoticeVisible.value).toBe(false);
  });

  it('shows nothing for a short blip', () => {
    const { fake, realtime } = onlineRealtime();

    followRealtimeNotice(realtime);
    fake.go('offline');
    vi.advanceTimersByTime(GRACE - 1);
    fake.go('online');
    vi.advanceTimersByTime(GRACE * 2);

    expect(realtimeNoticeVisible.value).toBe(false);
  });

  it('counts the grace period from the first moment down, not from each state change', () => {
    const { fake, realtime } = onlineRealtime();

    followRealtimeNotice(realtime);
    fake.go('reconnecting');
    vi.advanceTimersByTime(GRACE - 1);
    fake.go('offline');
    vi.advanceTimersByTime(1);

    expect(realtimeNoticeVisible.value).toBe(true);
  });

  it('uses the grace period it is given', () => {
    const { fake, realtime } = onlineRealtime();

    followRealtimeNotice(realtime, 100);
    fake.go('offline');
    vi.advanceTimersByTime(100);

    expect(realtimeNoticeVisible.value).toBe(true);
  });

  it('shows for a connection that never came online', () => {
    const realtime = createRealtime(fakeLink().link);

    followRealtimeNotice(realtime);
    vi.advanceTimersByTime(GRACE);

    expect(realtimeNoticeVisible.value).toBe(true);
  });

  it('goes away and stays away after the follower stops, even when the link closes late', () => {
    const { fake, realtime } = onlineRealtime();
    const stop = followRealtimeNotice(realtime);

    fake.go('offline');
    vi.advanceTimersByTime(GRACE);
    stop();

    expect(realtimeNoticeVisible.value).toBe(false);

    fake.go('offline');
    vi.advanceTimersByTime(GRACE * 2);

    expect(realtimeNoticeVisible.value).toBe(false);
  });
});

describe('keeping /realtime stable', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    realtimeNoticeVisible.value = false;
  });

  afterEach(() => vi.useRealTimers());

  it('refreshes once after a reconnect and shows the notice only for the long drop', () => {
    const { fake, refresh, gate } = gatedApp();

    gate.frameAnswered({});
    fake.go('online');
    fake.go('reconnecting');
    vi.advanceTimersByTime(GRACE);

    expect(realtimeNoticeVisible.value).toBe(true);
    expect(refresh).not.toHaveBeenCalled();

    fake.go('online');

    expect(realtimeNoticeVisible.value).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does nothing before the server answered /frame: no notice, no refresh, no /realtime call', () => {
    const { fake, refresh, gate } = gatedApp();

    gate.frameAnswered(undefined);
    fake.go('offline');
    vi.advanceTimersByTime(GRACE * 10);
    fake.go('online');
    fake.go('offline');
    fake.go('online');

    expect(realtimeNoticeVisible.value).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
    expect(fake.calls).toEqual([]);
  });

  it('hides the notice when the gate closes', () => {
    const { fake, gate } = gatedApp();

    gate.frameAnswered({});
    fake.go('online');
    fake.go('offline');
    vi.advanceTimersByTime(GRACE);
    gate.close();

    expect(realtimeNoticeVisible.value).toBe(false);
  });
});

describe('the open page follows the display language', () => {
  it('asks the server for the page and the frame again when the language changes', async () => {
    const language = ref('en');
    const reopen = vi.fn();

    reopenOnLanguage(language, reopen);
    await nextTick();

    expect(reopen).not.toHaveBeenCalled();

    language.value = 'nl';
    await nextTick();

    expect(reopen).toHaveBeenCalledTimes(1);
  });

  it('stops following when the server closes', async () => {
    const language = ref('en');
    const reopen = vi.fn();
    const stop = reopenOnLanguage(language, reopen);

    stop();
    language.value = 'nl';
    await nextTick();

    expect(reopen).not.toHaveBeenCalled();
  });
});
