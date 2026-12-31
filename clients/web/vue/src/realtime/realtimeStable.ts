// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { onReconnected, type Realtime } from '@nomercy-entertainment/rune';
import { followRealtimeNotice } from './realtimeNotice.ts';

/** Keeps the live connection honest: a notice when it stays down, one refresh of the followed state when it returns. The returned call stops both. */
export function keepRealtimeStable(
  realtime: Pick<Realtime, 'state' | 'onState'>,
  refresh: () => void,
): () => void {
  const stopNotice = followRealtimeNotice(realtime);
  const stopRefresh = onReconnected(realtime, refresh);

  return () => {
    stopNotice();
    stopRefresh();
  };
}
