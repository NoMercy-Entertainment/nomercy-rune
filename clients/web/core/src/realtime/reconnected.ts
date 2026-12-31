// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { Realtime } from './realtime.ts';

/** Calls back each time the connection returns online after a drop. The first connect is not a return: the page just loaded. */
export function onReconnected(realtime: Pick<Realtime, 'state' | 'onState'>, handler: () => void): () => void {
  let seenOnline = realtime.state() === 'online';
  let wasDown = false;

  return realtime.onState((state) => {
    if (state !== 'online') {
      wasDown = true;

      return;
    }

    if (seenOnline && wasDown) {
      handler();
    }

    seenOnline = true;
    wasDown = false;
  });
}
