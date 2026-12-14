// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { ActionContext, ActionData, JsonValue, OnMap, RunResult } from '@nomercy-entertainment/rune';

// The triggers the layer binds itself (gestures, keys, focus). Any other name in `on` is an event of the component.
const FIXED_TRIGGERS = new Set([
  'press',
  'longPress',
  'secondary',
  'focus',
  'blur',
  'hover',
  'change',
  'submit',
  'visible',
  'nearEnd',
  'drag',
  'drop',
]);

const FIXED_PREFIXES = ['key:', 'swipe:'] as const;

const isFixed = (name: string): boolean =>
  FIXED_TRIGGERS.has(name) || FIXED_PREFIXES.some((prefix) => name.startsWith(prefix));

type Payload = JsonValue | undefined;

const isPlainObject = (value: Payload): value is { readonly [key: string]: JsonValue } =>
  typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;

// The payload of an event as the values of its action: an object is the body as it is, a single
// value is `{ value }`, and anything else (a DOM event, nothing) sends nothing.
export function eventValues(payload: Payload): JsonValue | undefined {
  if (isPlainObject(payload))
    return payload;

  return typeof payload === 'string' || typeof payload === 'number' || typeof payload === 'boolean'
    ? { value: payload }
    : undefined;
}

export type RunAction = (action: ActionData, context: ActionContext) => Promise<RunResult>;

// One listener per event name of `on` that no fixed trigger owns, as the props a Vue view gets for `emit(name, payload)`.
export function eventListeners(
  on: OnMap | undefined,
  run: RunAction,
): Readonly<Record<string, (payload?: Payload) => void>> {
  return Object.fromEntries(Object.entries(on ?? {})
    .filter(([name]) => !isFixed(name))
    .map(([name, action]) => [
      `on${name.charAt(0).toUpperCase()}${name.slice(1)}`,
      (payload?: Payload): void => {
        const values = eventValues(payload);

        void run(action, values === undefined
          ? { trigger: name }
          : { trigger: name, values });
      },
    ]));
}
