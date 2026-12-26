// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { canShareWith, shareHandler, type RuneClient, type ShareHost, type Text, type UiAction } from '@nomercy-entertainment/rune';
import { inject, shallowRef, type InjectionKey, type Plugin, type ShallowRef } from 'vue';
import type { Registry } from './registry.ts';
import { browserShareHost } from './share.ts';

export type Translate = (text: Text) => string;

// The server's word for a text, else the app's own. A view that shows it draws again when new words come.
export function serverFirst(client: RuneClient, translate: Translate): Translate {
  const { words } = client.store;
  const takes = shallowRef(0);

  words.subscribe(() => {
    takes.value += 1;
  });

  return (text) => {
    void takes.value;

    return words.say(text) ?? translate(text);
  };
}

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
  // What the "share" action uses. Defaults to the share of the browser, then the clipboard.
  readonly shareHost?: ShareHost;
}

const RUNE: InjectionKey<RuneContext> = Symbol('rune');

// The items of the last "menu" action that ran, until the menu closes.
export type MenuRequest = ShallowRef<readonly UiAction[] | undefined>;

const MENU_REQUEST: InjectionKey<MenuRequest> = Symbol('rune-menu-request');

export function createRune(context: RuneContext) {
  return {
    install(app) {
      const { client } = context;
      const request: MenuRequest = shallowRef(undefined);

      app.provide(RUNE, { ...context, translate: serverFirst(client, context.translate) });
      app.provide(MENU_REQUEST, request);

      // A handler the host registered first stays: these are the defaults.
      if (!client.hasAction('menu')) {
        client.onAction('menu', (action) => {
          request.value = action.items;
        });
      }

      const host = context.shareHost ?? browserShareHost();

      if (!client.hasAction('share') && canShareWith(host)) {
        client.onAction('share', shareHandler(host));
      }
    },
  } as const satisfies Plugin;
}

export function useMenuRequest(): MenuRequest {
  const request = inject(MENU_REQUEST, undefined);

  if (request === undefined) {
    throw new Error('Rune is not set up: call app.use(createRune({ client, registry, translate })) first.');
  }

  return request;
}

export function useRune(): RuneContext {
  const context = inject(RUNE, undefined);

  if (context === undefined) {
    throw new Error('Rune is not set up: call app.use(createRune({ client, registry, translate })) first.');
  }

  return context;
}
