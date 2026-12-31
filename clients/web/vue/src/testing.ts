// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import {
  createRuneClient,
  type Clock,
  type Contract,
  type RealtimeLink,
  type RealtimeMethod,
  type RealtimeState,
  type RuneClient,
  type RuneJson,
  type Text,
  type Transport,
} from '@nomercy-entertainment/rune';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createRune, pageTimers, type Timers, type Translate } from './plugin.ts';
import type { Registry } from './registry.ts';
import { RunePage } from './views.ts';

export interface MountOptions {
  // The answer of the page, served at `link`.
  readonly answer: RuneJson;
  readonly contract: Contract;
  readonly registry: Registry;
  // Every other request: the writes and the slots a test wants to answer. Without it, they get a 404.
  readonly transport?: Transport;
  readonly translate?: Translate;
  // The timer of the layer (long press). Pass `fakeTimers().timers` to move time by hand.
  readonly timers?: Timers;
  readonly link?: string;
  // Runs before the page opens: set the navigate and action handlers here.
  readonly setup?: (client: RuneClient) => void;
}

export interface MountedRune {
  readonly wrapper: VueWrapper;
  readonly client: RuneClient;
}

/** A /realtime connection a test drives, as the server does; `calls` lists what the app invoked. */
export function fakeLink(resync = '[]', answer: (method: RealtimeMethod, argument: string) => string | undefined = () => undefined) {
  const calls: [RealtimeMethod, string][] = [];
  let message: (text: string) => void = () => undefined;
  let state: (next: RealtimeState) => void = () => undefined;

  const link = {
    invoke: (method, argument) => {
      calls.push([method, argument]);

      return Promise.resolve(answer(method, argument) ?? (method === 'Resync'
        ? resync
        : '{"status":"accepted"}'));
    },
    onMessage: (handler) => {
      message = handler;
    },
    onState: (handler) => {
      state = handler;
    },
  } as const satisfies RealtimeLink;

  return {
    link,
    calls,
    push: (envelope: object) => message(JSON.stringify(envelope)),
    go: (next: RealtimeState) => state(next),
  };
}

interface Repeat {
  stopped: boolean;
  handle: number | undefined;
}

// An interval of the client, made of the timers given: each run sets the next one.
function clockOf(timers: Timers) {
  return {
    setInterval: (handler, ms) => {
      const repeat: Repeat = { stopped: false, handle: undefined };

      const arm = (): void => {
        repeat.handle = timers.set(() => {
          if (repeat.stopped) return;

          arm();
          handler();
        }, ms);
      };

      arm();

      return repeat;
    },
    clearInterval: (repeat) => {
      repeat.stopped = true;

      if (repeat.handle !== undefined) {
        timers.clear(repeat.handle);
      }
    },
  } as const satisfies Clock<Repeat>;
}

export interface FakeTimers {
  readonly timers: Timers;
  // Moves time forward and runs every handler that is due, in order.
  readonly advance: (ms: number) => void;
}

interface Pending {
  readonly id: number;
  readonly at: number;
  readonly handler: () => void;
}

export function fakeTimers() {
  let now = 0;
  let next = 0;
  let pending: Pending[] = [];

  const set: Timers['set'] = (handler, ms) => {
    next += 1;

    pending.push({
      id: next,
      at: now + ms,
      handler,
    });

    return next;
  };

  const clear: Timers['clear'] = (handle) => {
    pending = pending.filter((entry) => entry.id !== handle);
  };

  const advance = (ms: number): void => {
    const end = now + ms;

    for (;;) {
      const due = pending
        .filter((entry) => entry.at <= end)
        .sort((first, second) => first.at - second.at || first.id - second.id)[0];

      if (due === undefined) break;

      pending = pending.filter((entry) => entry !== due);
      now = due.at;
      due.handler();
    }

    now = end;
  };

  return { timers: { set, clear }, advance } as const satisfies FakeTimers;
}

const plainTranslate = (text: Text): string =>
  typeof text === 'string'
    ? text
    : text.key;

// Mounts a page from its JSON in the document, with a fake transport. It returns when the page is drawn.
export async function mountRune(options: MountOptions): Promise<MountedRune> {
  const { answer, link = '/' } = options;

  const transport: Transport = async (request) =>
    request.method === 'GET' && request.url === link
      ? { status: 200, json: answer }
      : await options.transport?.(request) ?? { status: 404, json: { title: 'Not Found', status: 404 } };

  const client = createRuneClient({
    transport,
    contract: options.contract,
    clock: clockOf(options.timers ?? pageTimers),
  });

  options.setup?.(client);

  const drawn = new Promise<void>((resolve) => {
    const stop = client.store.subscribe((snapshot) => {
      if (snapshot.page !== undefined || snapshot.state.status === 'failed') {
        stop();
        resolve();
      }
    });
  });

  const plugin = createRune({
    client,
    registry: options.registry,
    translate: options.translate ?? plainTranslate,
    timers: options.timers,
  });

  const wrapper = mount(RunePage, {
    props: { link },
    global: { plugins: [plugin] },
    attachTo: document.body,
  });

  await drawn;
  await flushPromises();

  return { wrapper, client };
}
