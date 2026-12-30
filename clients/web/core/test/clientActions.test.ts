// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { describe, expect, it } from 'vitest';
import { createRuneClient, type ActionData, type RuneJson, type ShareHost } from '../src/index.ts';
import { createFakeClock, createFakeServer } from './fake.ts';
import { readAnswerFile, referenceContract } from './support.ts';

// The three actions a client runs by itself: share, menu and play.
const SHARE = { kind: 'share', target: 'https://example.com/item/1' } as const satisfies ActionData;
const PLAY = {
  kind: 'play',
  target: '',
  sources: [{ provider: 'catalog', key: 'product/2' }],
} as const satisfies ActionData;
const NAVIGATE = { kind: 'navigate', target: '/item/1' } as const satisfies ActionData;
const PREVIEW_ID = 'preview';
const MENU = {
  kind: 'menu',
  target: '',
  items: [
    { id: 'share', action: SHARE },
    { id: PREVIEW_ID, action: PLAY },
  ],
} as const satisfies ActionData;

function setup(page: RuneJson, shareHost?: ShareHost) {
  const server = createFakeServer();
  const client = createRuneClient({
    transport: server.transport,
    contract: referenceContract(),
    clock: createFakeClock(),
    shareHost,
  });

  server.serveJson('GET', '/test', 200, page);

  return { server, client };
}

describe('the actions a client runs by itself', () => {
  it('a page that has a share, a menu and a play action reads without a problem', async () => {
    const page = structuredClone(readAnswerFile('shop.featured.json')) as { components: { props: { actions: RuneJson[] } }[] };

    page.components[0]?.props.actions.push(
      { id: 'share', action: SHARE },
      { id: 'more', action: MENU },
      { id: PREVIEW_ID, action: PLAY },
    );

    const { client } = setup({ key: ['test'], slots: [page as unknown as RuneJson] });

    await client.open('/test');

    expect(client.store.getSnapshot().page?.slots).toHaveLength(1);
    expect(client.store.getSnapshot().problems).toEqual([]);
  });

  it('run: a play action reaches the handler of its kind with its sources', async () => {
    const { client } = setup({ key: ['test'], slots: [] });
    const seen: string[] = [];

    client.onAction('play', (action) => {
      seen.push(JSON.stringify(action.sources));
    });

    expect((await client.run(PLAY)).status).toBe('ok');
    expect(seen).toEqual(['[{"provider":"catalog","key":"product/2"}]']);
  });

  describe('a write that names the page to open when it worked', () => {
    const SLOT = '/test/items';
    const page = {
      key: ['test'],
      slots: [{
        key: ['test', 'items'],
        link: SLOT,
        update: [{ when: 'changed', data: 'Lists' }],
        components: [],
      }],
    } as const satisfies RuneJson;
    const REMOVE = {
      kind: 'request',
      method: 'DELETE',
      target: '/lists/1',
      thenOpen: '/lists',
    } as const satisfies ActionData;

    it.each([
      { answer: 200, opened: [['/lists', { replace: true }]] },
      { answer: 404, opened: [] },
    ])('opens $opened after an answer of $answer', async ({ answer, opened }) => {
      const { server, client } = setup(page);
      const pages: unknown[] = [];

      client.onNavigate((...asked) => {
        pages.push(asked);
      });

      server.serveJson('DELETE', '/lists/1', answer, { status: 'ok' });
      await client.run(REMOVE);

      expect(pages).toEqual(opened);
    });

    // The thing is gone: its page would ask for itself again and report that it cannot be found.
    it.each([
      { answer: 200, asked: 0 },
      { answer: 404, asked: 1 },
    ])('a change heard meanwhile loads the slot $asked times after an answer of $answer', async ({ answer, asked }) => {
      const { server, client } = setup(page);

      server.serveJson('DELETE', '/lists/1', answer, { status: 'ok' });
      server.serveJson('GET', SLOT, 200, page.slots[0]);
      client.onNavigate(() => undefined);
      await client.open('/test');

      const running = client.run(REMOVE);

      await client.applyChange({ changed: ['Lists'] });
      await running;

      expect(server.urls().filter((url) => url === SLOT)).toHaveLength(asked);
    });
  });

  it('canRun: play with no handler is false, with a handler it is true', () => {
    const { client } = setup({ key: ['test'], slots: [] });

    expect(client.canRun(PLAY)).toBe(false);

    client.onAction('play', () => undefined);

    expect(client.canRun(PLAY)).toBe(true);
  });

  it('canRun: share with no handler is false, request and navigate are always true', () => {
    const { client } = setup({ key: ['test'], slots: [] });

    expect(client.canRun(SHARE)).toBe(false);
    expect(client.canRun(NAVIGATE)).toBe(true);

    expect(client.canRun({
      kind: 'request',
      target: '/like',
      method: 'POST',
    })).toBe(true);
  });

  it('canRun: a menu is true while one item can run, and false when none can', () => {
    const { client } = setup({ key: ['test'], slots: [] });

    expect(client.canRun(MENU)).toBe(false);

    client.onAction('share', () => undefined);

    expect(client.canRun(MENU)).toBe(true);
  });
});

describe('the share a client runs by default', () => {
  const page = { key: ['test'], slots: [] } as const satisfies RuneJson;

  it('shares the url with the native share of the host', async () => {
    const shared: string[] = [];
    const { client } = setup(page, {
      share: (url) => {
        shared.push(url);

        return Promise.resolve();
      },
    });

    expect(client.canRun(SHARE)).toBe(true);
    expect((await client.run(SHARE)).status).toBe('ok');
    expect(shared).toEqual(['https://example.com/item/1']);
  });

  it('copies the url and tells the host when there is no native share', async () => {
    const copied: string[] = [];
    const told: string[] = [];
    const { client } = setup(page, {
      copy: (text) => {
        copied.push(text);

        return Promise.resolve();
      },
      notify: (message) => {
        told.push(message);
      },
    });

    expect((await client.run(SHARE)).status).toBe('ok');
    expect(copied).toEqual(['https://example.com/item/1']);
    expect(told).toEqual(['copied']);
  });

  it('a native share the user closed does not copy', async () => {
    const copied: string[] = [];
    const { client } = setup(page, {
      share: () => Promise.reject(new DOMException('closed', 'AbortError')),
      copy: (text) => {
        copied.push(text);

        return Promise.resolve();
      },
    });

    expect((await client.run(SHARE)).status).toBe('ok');
    expect(copied).toEqual([]);
  });

  it('a native share that fails falls back to the copy', async () => {
    const copied: string[] = [];
    const { client } = setup(page, {
      share: () => Promise.reject(new Error('no')),
      copy: (text) => {
        copied.push(text);

        return Promise.resolve();
      },
    });

    expect((await client.run(SHARE)).status).toBe('ok');
    expect(copied).toEqual(['https://example.com/item/1']);
  });

  it('hasAction tells a registered handler from none', () => {
    const { client } = setup(page);

    expect(client.hasAction('menu')).toBe(false);

    client.onAction('menu', () => undefined);

    expect(client.hasAction('menu')).toBe(true);
  });

  it('a handler the host registers replaces the default', async () => {
    const seen: string[] = [];
    const { client } = setup(page, { share: () => Promise.resolve() });

    client.onAction('share', (action) => {
      seen.push(action.target);
    });

    await client.run(SHARE);

    expect(seen).toEqual(['https://example.com/item/1']);
  });
});
