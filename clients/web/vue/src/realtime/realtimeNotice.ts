// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { REALTIME_TIMINGS, type Realtime, type RealtimeState } from '@nomercy-entertainment/rune';
import { ref } from 'vue';

/** True while the live connection stayed down longer than the grace period; the app shell shows a quiet notice. */
export const realtimeNoticeVisible = ref(false);

/** Shows the notice after the connection stayed down for the grace period, and hides it when online again. The returned call stops it. */
export function followRealtimeNotice(
  realtime: Pick<Realtime, 'state' | 'onState'>,
  graceMs: number = REALTIME_TIMINGS.noticeGraceMs,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clear = (): void => {
    clearTimeout(timer);
    timer = undefined;
  };

  const update = (state: RealtimeState): void => {
    if (state === 'online') {
      clear();
      realtimeNoticeVisible.value = false;

      return;
    }

    timer ??= setTimeout(() => {
      realtimeNoticeVisible.value = true;
    }, graceMs);
  };

  update(realtime.state());
  const stopListening = realtime.onState(update);

  return () => {
    stopListening();
    clear();
    realtimeNoticeVisible.value = false;
  };
}
