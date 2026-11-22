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
  type RuneClient,
  type RuneJson,
  type Text,
  type Transport,
} from '@nomercy-entertainment/rune';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createRune, type Translate } from './plugin.ts';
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
  readonly link?: string;
  // Runs before the page opens: set the navigate and action handlers here.
  readonly setup?: (client: RuneClient) => void;
}

export interface MountedRune {
  readonly wrapper: VueWrapper;
  readonly client: RuneClient;
}

const clock = {
  setInterval: (handler, ms) => window.setInterval(handler, ms),
  clearInterval: (handle) => {
    window.clearInterval(handle);
  },
} as const satisfies Clock<number>;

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
      : await options.transport?.(request) ?? { status: 404, json: { status: 'error' } };

  const client = createRuneClient({
    transport,
    contract: options.contract,
    clock,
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
