// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { RuneClient, Text } from '@nomercy-entertainment/rune';
import { inject, type InjectionKey, type Plugin } from 'vue';
import type { Registry } from './registry.ts';

export type Translate = (text: Text) => string;

// The one timer of the layer (long press). A test passes a fake one: time is passed in.
export interface Timers {
  set: (handler: () => void, ms: number) => number;
  clear: (handle: number) => void;
}

export const pageTimers = {
  set: (handler, ms) => window.setTimeout(handler, ms),
  clear: (handle) => {
    window.clearTimeout(handle);
  },
} as const satisfies Timers;

// What every view of the layer needs, given once by the app.
export interface RuneContext {
  readonly client: RuneClient;
  readonly registry: Registry;
  readonly translate: Translate;
  // Defaults to the timer of the page.
  readonly timers?: Timers;
}

const RUNE: InjectionKey<RuneContext> = Symbol('rune');

export function createRune(context: RuneContext) {
  return {
    install(app) {
      app.provide(RUNE, context);
    },
  } as const satisfies Plugin;
}

export function useRune(): RuneContext {
  const context = inject(RUNE, undefined);

  if (context === undefined) {
    throw new Error('Rune is not set up: call app.use(createRune({ client, registry, translate })) first.');
  }

  return context;
}
