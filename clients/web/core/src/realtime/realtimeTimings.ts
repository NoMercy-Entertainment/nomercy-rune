// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

/** The timings of the live connection, named once; a test or a build can pass its own. */
export interface RealtimeTimings {
  /** The first wait before a closed connection tries again; it doubles per failure. */
  restartDelayMs: number;
  /** The longest wait, so a server without /realtime is asked once a minute, not in a loop. */
  restartDelayMaxMs: number;
  /** The waits of SignalR's own reconnect attempts, before it gives up and closes. */
  reconnectDelaysMs: readonly number[];
  /** How long the connection may stay down before the user sees a notice; shorter blips stay quiet. */
  noticeGraceMs: number;
  /** How close an old hub event and its /realtime copy arrive to count as one event. */
  handoverWindowMs: number;
}

export const REALTIME_TIMINGS = {
  restartDelayMs: 5000,
  restartDelayMaxMs: 60000,
  reconnectDelaysMs: [0, 2000, 10000, 30000],
  noticeGraceMs: 5000,
  handoverWindowMs: 2000,
} as const satisfies RealtimeTimings;
