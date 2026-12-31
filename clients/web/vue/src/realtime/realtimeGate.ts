// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { shallowRef } from 'vue';

// Without Rune the app uses the hubs. With Rune, wait for the selected server's frame.
const fallback = shallowRef(true);

export function usesHubFallback(): boolean {
  return fallback.value;
}

export function openAfterFrame(open: () => () => void) {
  let close: (() => void) | undefined;

  fallback.value = false;

  return {
    frameAnswered(frame: object | undefined): void {
      if (close !== undefined) return;

      fallback.value = frame === undefined;

      if (fallback.value) return;

      close = open();
    },
    close(): void {
      fallback.value = false;
      close?.();
      close = undefined;
    },
  } as const;
}
