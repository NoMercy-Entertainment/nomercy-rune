// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { describe, expect, it } from 'vitest';
import {
  createRuneClient,
  createPageStore,
  deviceHeader,
  fetchTransport,
  parseRune,
  readSlot,
  type ActionData,
  type FetchFunction,
  type PageStore,
  type ReadComponent,
  type ReadSlot,
  type RuneClient,
  type RuneJson,
} from '../src/index.ts';
import { isList, isRecord } from '../src/json.ts';
import { createFakeClock, createFakeServer, lockRow } from './fake.ts';
import { readAnswerFile, referenceContract } from './support.ts';

const contract = referenceContract();

const CONTINUE = 'shop.recent.before.json';
const DEPARTMENTS = 'shop.departments.json';
const HERO = 'shop.featured.json';
const LINK_CONTINUE = '/shop/recent';
const ONE_PRODUCT = 'shop.recent.only.json';
const ONE_PRODUCT_TARGET = '/shop/recent?only=product%2F2';
const gardenFilter = () => ({ department: 'garden' } as const satisfies RuneJson);

// Lets every promise that is waiting on the fake server finish: the chain is promises only, so it drains in microtasks.
const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 100; turn += 1) {
    await Promise.resolve();
  }
};

function pageOf(...files: string[]): RuneJson {
  return { key: ['test'], slots: files.map(readAnswerFile) };
}

function isActionData(node: RuneJson): node is ActionData {
  return isRecord(node) && typeof node.kind === 'string' && typeof node.target === 'string';
}

function findActions(node: RuneJson): ActionData[] {
  if (isList(node))
    return node.flatMap(findActions);

  if (!isRecord(node))
    return [];

  const own = isActionData(node)
    ? [node]
    : [];

  return own.concat(Object.values(node).flatMap(findActions));
}

// An action as a saved answer holds it, found by its target (and the id in its body).
function actionIn(file: string, target: string, id?: string): ActionData {
  const found = findActions(readAnswerFile(file)).find((action) =>
    action.target === target && (id === undefined || JSON.stringify(action.body).includes(`"${id}"`)));

  if (found === undefined)
    throw new Error(`${file} has no action for ${target}`);

  return found;
}

type LastAnswer = (link: string) => RuneJson | undefined;

function setup(page: RuneJson, lastAnswer: LastAnswer = () => undefined) {
  const server = createFakeServer();
  const clock = createFakeClock();
  const client = createRuneClient({
    transport: server.transport,
    contract,
    clock,
    lastAnswer,
  });

  server.serveJson('GET', '/test', 200, page);

  return {
    server,
    clock,
    client,
  };
}

// A page made of saved slot answers.
async function openPage(...files: string[]) {
  const world = setup(pageOf(...files));

  await world.client.open('/test');

  return world;
}

// A page that is a saved page answer.
async function openSaved(file: string) {
  const world = setup(readAnswerFile(file));

  await world.client.open('/test');

  return world;
}

const slotsOf = (client: RuneClient): readonly ReadSlot[] =>
  client.store.getSnapshot().page?.slots ?? [];

function slotAt(client: RuneClient, link: string): ReadSlot {
  const slot = slotsOf(client).find((item) => item.link === link);

  if (slot === undefined)
    throw new Error(`no slot ${link}`);

  return slot;
}

// What reading a saved slot answer gives: the content a reload of it must leave in the page.
const savedSlot = (file: string): ReadSlot => readSlot(readAnswerFile(file), contract).value;

const slotOfStore = (store: PageStore, link: string): ReadSlot | undefined =>
  store.getSnapshot().page?.slots.find((slot) => slot.link === link);

const itemCount = (component: ReadComponent | undefined): number => {
  const items = component?.props.items;

  return isList(items)
    ? items.length
    : 0;
};

const problemKinds = (client: RuneClient): string[] =>
  client.store.getSnapshot().problems.map((problem) => problem.kind);

describe('the abilities the runtime proves', () => {
  it('update.pageLoad: shown() loads again the slots with a pageLoad rule, and no other', async () => {
    const { server, client } = await openPage(CONTINUE, HERO, DEPARTMENTS);

    server.serve('shop.recent.after.json', 'shop.featured.json');
    await client.shown();

    expect(server.urls()).toEqual(['/test', LINK_CONTINUE, '/shop/featured']);
    expect(slotAt(client, LINK_CONTINUE).components).toEqual(savedSlot('shop.recent.after.json').components);
  });

  it('update.interval: the timer starts on open, runs on the passed-in clock, and stops on close', async () => {
    const { server, clock, client } = await openPage('abilities.actions.json');

    server.serve('abilities.actions.json');

    expect(clock.active()).toBe(1);

    clock.advance(4999);
    await settle();

    expect(server.urls()).toEqual(['/test']);

    clock.advance(1);
    await settle();

    expect(server.urls()).toEqual(['/test', '/abilities/actions']);

    client.close();

    expect(clock.active()).toBe(0);

    clock.advance(20000);
    await settle();

    expect(server.urls()).toHaveLength(2);
  });

  it('update.changed: a change loads again the slots that listen to that data, and no other', async () => {
    const { server, client } = await openPage(CONTINUE, DEPARTMENTS);

    server.serve('shop.recent.after.json');

    await client.applyChange({ changed: ['Nothing'] });

    expect(server.urls()).toEqual(['/test']);

    await client.applyChange({ changed: ['Viewed'] });

    expect(server.urls()).toEqual(['/test', LINK_CONTINUE]);
  });

  it('change.removed: a thing leaves the slots with that data, with no request', async () => {
    const { server, client } = await openPage(CONTINUE, DEPARTMENTS);
    const remove = actionIn(CONTINUE, '/shop/viewed', '1');

    server.serve('shop.recent-remove.answer.json');
    client.onConfirm(() => true);

    const result = await client.run(remove);
    const items = slotAt(client, LINK_CONTINUE).components[0]?.props.items;

    expect(result.status).toBe('ok');
    expect(server.urls()).toEqual(['/test', '/shop/viewed']);
    expect(JSON.stringify(items)).not.toContain('product/1');
    expect(JSON.stringify(items)).toContain('product/2');
  });

  it('change.removed: the last thing of a slot makes the slot load again, one time', async () => {
    const { server, client } = await openPage(CONTINUE);

    server.serve('shop.recent-remove.answer.json', 'shop.recent-remove.last.answer.json', 'shop.recent.empty.json');
    client.onConfirm(() => true);

    await client.run(actionIn(CONTINUE, '/shop/viewed', '1'));
    await client.run(actionIn(CONTINUE, '/shop/viewed', '2'));

    expect(server.urls().filter((url) => url === LINK_CONTINUE)).toHaveLength(1);
    expect(slotAt(client, LINK_CONTINUE).components).toEqual([]);
  });

  it('change.removed: a name in "data" leaves the slots that do not listen to it alone', () => {
    const store = createPageStore(contract);

    store.setPage(pageOf(CONTINUE, DEPARTMENTS));

    const before = store.getSnapshot().page;
    const result = store.applyChange({ removed: [{ shows: 'product/1', data: 'Catalog' }] });

    expect(result.slotsToReload).toEqual([]);
    expect(store.getSnapshot().page).toBe(before);
  });

  it('change.updated: the component that shows the thing loads again, and nothing else', async () => {
    const { server, client } = await openPage(CONTINUE, DEPARTMENTS);
    const others = slotAt(client, '/shop/departments');

    server.serve('shop.like.answer.json', ONE_PRODUCT);

    const like = actionIn(CONTINUE, '/products/2/like');
    const result = await client.run(like);

    expect(result.status).toBe('ok');
    expect(server.urls()).toEqual(['/test', '/products/2/like', ONE_PRODUCT_TARGET]);

    expect(slotAt(client, LINK_CONTINUE).components)
      .toEqual(savedSlot('shop.recent.after-like.json').components);

    expect(slotAt(client, '/shop/departments')).toBe(others);
  });

  it('change.updated: a component without an address of its own loads its whole slot', () => {
    const store = createPageStore(contract);
    const page = JSON.stringify(pageOf(CONTINUE)).replaceAll('"target":"/shop/recent?', '"was":"');

    store.setPage(parseRune(page));

    expect(store.applyChange({ updated: ['product/2'] }))
      .toEqual({ slotsToReload: [LINK_CONTINUE], componentsToReload: [] });
  });

  it('change.updated: a change of many things in one slot asks that slot one time', () => {
    const store = createPageStore(contract);
    const few = ['product/1', 'product/2', 'product/3', 'product/4'];

    store.setPage(readAnswerFile('shop.department.json'));

    expect(store.applyChange({ updated: few }).componentsToReload).toHaveLength(few.length);

    expect(store.applyChange({ updated: [...few, 'product/5'] }))
      .toEqual({ slotsToReload: ['/departments/garden/Products'], componentsToReload: [] });
  });

  it('target: a component the server no longer sends goes, and the rest of its slot stays', async () => {
    const { server, client } = await openPage(CONTINUE);

    server.serveJson('GET', ONE_PRODUCT_TARGET, 204, null);
    await client.applyChange({ updated: ['product/2'] });

    const left = JSON.stringify(slotAt(client, LINK_CONTINUE).components);

    expect(server.urls()).toEqual(['/test', ONE_PRODUCT_TARGET]);
    expect(left).not.toContain('product/2');
    expect(left).toContain('product/1');
  });

  it('target: a slot that loses its last component this way loads again', async () => {
    const { server, client } = await openPage(CONTINUE);

    server.serveJson('GET', ONE_PRODUCT_TARGET, 204, null);
    server.serve('shop.recent.empty.json');
    client.store.applyChange({ removed: [{ shows: 'product/1' }] });
    await client.applyChange({ updated: ['product/2'] });

    expect(server.urls()).toEqual(['/test', ONE_PRODUCT_TARGET, LINK_CONTINUE]);
    expect(slotAt(client, LINK_CONTINUE).components).toEqual([]);
  });

  it('target: a failed load keeps the component, and retry() asks only that component', async () => {
    const { server, client } = await openPage(CONTINUE);
    const kept = slotAt(client, LINK_CONTINUE);

    server.rejectAll('GET', ONE_PRODUCT_TARGET, 'offline');
    server.serve(ONE_PRODUCT);
    await client.applyChange({ updated: ['product/2'] });

    const state = client.store.getSnapshot().slots[LINK_CONTINUE];

    expect(slotAt(client, LINK_CONTINUE)).toBe(kept);
    expect(state?.status).toBe('failed');

    if (state?.status !== 'failed')
      throw new Error('not failed');

    state.retry();
    await settle();

    expect(server.urls()).toEqual(['/test', ONE_PRODUCT_TARGET, ONE_PRODUCT_TARGET]);
    expect(client.store.getSnapshot().slots[LINK_CONTINUE]?.status).toBe('ready');
  });

  it('target: an answer that comes after the slot was loaded again is dropped', async () => {
    const { server, client } = await openPage(CONTINUE);
    const release = server.hold(ONE_PRODUCT);

    server.serve('shop.recent.after.json');

    const pending = client.applyChange({ updated: ['product/2'] });

    await client.shown();
    release();
    await pending;

    expect(slotAt(client, LINK_CONTINUE).components)
      .toEqual(savedSlot('shop.recent.after.json').components);
  });

  it('target: a slot that is still loading is asked again whole, so no old answer lands last', async () => {
    const { server, client } = await openPage(CONTINUE);
    const release = server.hold(CONTINUE);

    server.serve('shop.recent.after-like.json');

    const slow = client.shown();

    await client.applyChange({ updated: ['product/2'] });
    release();
    await slow;

    expect(server.urls()).toEqual(['/test', LINK_CONTINUE, LINK_CONTINUE]);

    expect(slotAt(client, LINK_CONTINUE).components)
      .toEqual(savedSlot('shop.recent.after-like.json').components);
  });

  it('target: a slot that was asked with a body asks its component with the same body', async () => {
    const { server, client } = await openPage(CONTINUE);
    const filtered = {
      ...readAnswerFile(CONTINUE) as Record<string, RuneJson>,
      body: gardenFilter(),
    };

    server.serveJson('QUERY', LINK_CONTINUE, 200, filtered);
    server.serveJson('QUERY', ONE_PRODUCT_TARGET, 200, readAnswerFile(ONE_PRODUCT));

    await client.run({
      kind: 'request',
      method: 'QUERY',
      target: LINK_CONTINUE,
      body: gardenFilter(),
    });

    await client.applyChange({ updated: ['product/2'] });

    expect(server.requests.at(2)?.method).toBe('QUERY');
    expect(server.requests.at(2)?.url).toBe(ONE_PRODUCT_TARGET);
    expect(server.requests.at(2)?.body).toEqual(gardenFilter());
  });

  it('change.changed: a write that changed a kind of data loads again the slots that listen to it', async () => {
    const { server, client } = await openSaved('shop.lists.new.json');
    const create = actionIn('shop.lists.new.json', '/lists');

    server.serve('shop.lists.create.answer.json');
    server.serveJson('GET', '/lists/new/Details', 200, findSlot('shop.lists.new.json'));

    const result = await client.run(create);

    expect(result.status).toBe('ok');
    expect(server.urls()).toEqual(['/test', '/lists', '/lists/new/Details']);
  });

  it('next: a list asks its next address, adds the items, and ends when there is no next', async () => {
    const { server, client } = await openSaved('shop.department.json');

    server.serve('shop.department.Products.next.json');

    const first = slotsOf(client)[0]?.components[0];
    const second = savedSlot('shop.department.Products.next.json').components[0];

    expect(first?.props.next).toBe(lockRow('shop.department.Products.next.json').url);

    if (first === undefined)
      throw new Error('no list');

    await client.loadNext(first);

    const joined = slotsOf(client)[0]?.components[0];

    expect(itemCount(joined)).toBe(itemCount(first) + itemCount(second));
    expect(joined?.props.next).toBeUndefined();

    if (joined === undefined)
      throw new Error('no list');

    await client.loadNext(joined);

    expect(server.urls()).toEqual(['/test', lockRow('shop.department.Products.next.json').url]);
  });

  it('next: an answer that comes after the slot was loaded again is dropped', async () => {
    const { server, client } = await openSaved('shop.department.json');
    const list = slotsOf(client)[0]?.components[0];
    const release = server.hold('shop.department.Products.next.json');

    server.serveJson('GET', '/departments/garden/Products', 200, findSlot('shop.department.json'));

    if (list === undefined)
      throw new Error('no list');

    const pending = client.loadNext(list);

    await client.applyChange({ changed: ['Catalog'] });
    release();
    await pending;

    expect(itemCount(slotsOf(client)[0]?.components[0])).toBe(itemCount(list));
  });

  const openWithNextPart = async () => {
    const opened = await openSaved('shop.department.json');
    const list = slotsOf(opened.client)[0]?.components[0];

    if (list === undefined)
      throw new Error('no list');

    opened.server.serve('shop.department.Products.next.json');
    await opened.client.loadNext(list);

    return { ...opened, list };
  };

  it('next: a live update of the list keeps the parts that were loaded', async () => {
    const { server, client } = await openWithNextPart();
    const joined = slotsOf(client)[0]?.components[0];

    server.serveJson('GET', '/departments/garden/Products', 200, findSlot('shop.department.json'));
    await client.applyChange({ changed: ['Catalog'] });

    expect(slotsOf(client)[0]?.components[0]).toEqual(joined);
  });

  it('next: an answer to another question starts the list again', async () => {
    const { server, client, list } = await openWithNextPart();
    const slot = findSlot('shop.department.json');

    if (!isRecord(slot) || !isList(slot.key))
      throw new Error('no slot');

    server.serveJson('GET', '/departments/garden/Products', 200, { ...slot, key: [...slot.key, 'red'] });
    await client.applyChange({ changed: ['Catalog'] });

    expect(slotsOf(client)[0]?.components[0]).toEqual(list);
  });

  it('confirm: the action runs only when the confirm handler says yes', async () => {
    const { server, client } = await openPage(CONTINUE);
    const remove = actionIn(CONTINUE, '/shop/viewed', '1');
    const asked: string[] = [];

    server.serve('shop.recent-remove.answer.json');

    client.onConfirm((text) => {
      asked.push(JSON.stringify(text));

      return false;
    });

    expect((await client.run(remove)).status).toBe('canceled');
    expect(server.urls()).toEqual(['/test']);
    expect(asked).toEqual([JSON.stringify(remove.confirm)]);

    client.onConfirm(() => true);

    expect((await client.run(remove)).status).toBe('ok');
    expect(server.urls()).toEqual(['/test', '/shop/viewed']);
  });

  it('errors: a wrong field comes back by its name and the change is not applied', async () => {
    const { server, client } = await openSaved('shop.lists.new.json');
    const create = actionIn('shop.lists.new.json', '/lists');

    server.serve('shop.lists.create.empty-name.answer.json');

    const result = await client.run(create);

    expect(result.status).toBe('failed');
    expect(result.problem?.errors).toEqual([{ detail: 'Give the list a name', pointer: '#/name' }]);
    expect(server.urls()).toEqual(['/test', '/lists']);
  });

  it('actions: navigate, request and an app kind each run by the handler for their kind', async () => {
    const { server, client } = await openPage(CONTINUE);
    const calls: string[] = [];
    const share = actionIn(CONTINUE, '/products/2');

    client.onNavigate((target, context) => {
      calls.push(`navigate ${target} ${JSON.stringify(context)}`);
    });

    client.onAction('share', (action) => {
      calls.push(`${action.kind} ${action.target}`);
    });

    server.serve('shop.like.answer.json');

    expect((await client.run({ kind: 'navigate', target: '/products/2' }, { from: 'card' })).status).toBe('ok');
    expect((await client.run(share)).status).toBe('ok');
    expect((await client.run(actionIn(CONTINUE, '/products/2/like'))).status).toBe('ok');
    expect(calls).toEqual(['navigate /products/2 {"from":"card"}', 'share /products/2']);
    expect(server.requests.at(1)?.method).toBe('POST');
    expect(server.requests.at(1)?.body).toEqual({ value: true });
  });

  it('actions: a QUERY request to a slot of the page loads that slot again with the body', async () => {
    const { server, client } = await openPage(CONTINUE, DEPARTMENTS);
    const filtered = {
      ...readAnswerFile(CONTINUE) as Record<string, RuneJson>,
      body: gardenFilter(),
    };

    server.serveJson('QUERY', LINK_CONTINUE, 200, filtered);

    const first = await client.run({
      kind: 'request',
      method: 'QUERY',
      target: LINK_CONTINUE,
      body: gardenFilter(),
    });

    expect(first.status).toBe('ok');
    expect(server.requests.at(1)?.method).toBe('QUERY');
    expect(server.requests.at(1)?.body).toEqual(gardenFilter());
    expect(client.store.getSnapshot().page?.slots[0]?.body).toEqual(gardenFilter());

    // A second choice keeps the first: the slot is asked with what it was asked with, and the new value over it.
    await client.run({
      kind: 'request',
      method: 'QUERY',
      target: LINK_CONTINUE,
    }, { values: { color: 'green' } });

    expect(server.requests.at(2)?.body).toEqual({ ...gardenFilter(), color: 'green' });
    expect(server.urls()).toEqual(['/test', LINK_CONTINUE, LINK_CONTINUE]);
  });

  it('shows: a change finds a component by the thing it shows', () => {
    const store = createPageStore(contract);

    store.setPage(pageOf(CONTINUE, DEPARTMENTS));

    expect(store.applyChange({ updated: ['product/2'] })).toEqual({
      slotsToReload: [],
      componentsToReload: [{ link: LINK_CONTINUE, target: ONE_PRODUCT_TARGET }],
    });

    expect(store.applyChange({ updated: ['product/0'] }))
      .toEqual({ slotsToReload: [], componentsToReload: [] });

    store.applyChange({ removed: [{ shows: 'product/1', data: 'Catalog' }] });
    expect(JSON.stringify(slotOfStore(store, LINK_CONTINUE))).toContain('product/1');

    store.applyChange({ removed: [{ shows: 'product/1' }] });
    expect(JSON.stringify(slotOfStore(store, LINK_CONTINUE))).not.toContain('product/1');
  });
});

describe('the values of a submit', () => {
  const SEND = {
    kind: 'request',
    method: 'POST',
    target: '/lists',
  } as const satisfies ActionData;

  async function submit(action: ActionData, context: Parameters<RuneClient['run']>[1]) {
    const { server, client } = await openPage(CONTINUE);

    server.serveJson('POST', '/lists', 200, { status: 'ok' });

    const result = await client.run(action, context);

    return {
      result,
      sent: server.requests.at(1),
      client,
    };
  }

  it('values: an action with no body sends the values as the body', async () => {
    const { result, sent } = await submit(SEND, { values: { name: 'Road trip', count: 3 } });

    expect(result.status).toBe('ok');
    expect(sent?.body).toEqual({ name: 'Road trip', count: 3 });
  });

  it('values: an action with an object body gets the values laid over it by name', async () => {
    const { sent } = await submit(
      { ...SEND, body: { name: 'Old', kind: 'wishlist' } },
      { values: { name: 'Road trip', extra: true } },
    );

    expect(sent?.body).toEqual({
      name: 'Road trip',
      kind: 'wishlist',
      extra: true,
    });
  });

  it('values: without values the body of the action goes as it is', async () => {
    const { sent } = await submit({ ...SEND, body: { kind: 'wishlist' } }, {});

    expect(sent?.body).toEqual({ kind: 'wishlist' });
  });

  it('values: a navigate action ignores them: no request, and the handler does not get them', async () => {
    const { server, client } = await openPage(CONTINUE);
    const contexts: string[] = [];

    client.onNavigate((_target, context) => {
      contexts.push(JSON.stringify(context));
    });

    const result = await client.run(
      { kind: 'navigate', target: '/products/2' },
      { values: { name: 'x' }, trigger: 'submit' },
    );

    expect(result.status).toBe('ok');
    expect(server.urls()).toEqual(['/test']);
    expect(contexts).toEqual(['{"trigger":"submit"}']);
  });
});

describe('the failure model', () => {
  it('failure (a): a transport that rejects fails the slot, keeps the content, and retry() recovers it', async () => {
    const { server, clock, client } = await openPage(CONTINUE);
    const kept = slotAt(client, LINK_CONTINUE);

    server.rejectAll('GET', LINK_CONTINUE, 'offline');
    server.serve('shop.recent.after.json');
    await client.shown();

    const state = client.store.getSnapshot().slots[LINK_CONTINUE];

    expect(state?.status).toBe('failed');
    expect(slotAt(client, LINK_CONTINUE)).toBe(kept);

    if (state?.status !== 'failed')
      throw new Error('not failed');

    state.retry();
    await settle();

    expect(client.store.getSnapshot().slots[LINK_CONTINUE]?.status).toBe('ready');
    expect(clock.active()).toBe(0);
  });

  it('failure (a): a status of 500 or more fails the slot, and a failed page keeps its old content', async () => {
    const { server, client } = await openPage(CONTINUE);

    server.serveJson('GET', LINK_CONTINUE, 503, { status: 'error' });
    await client.shown();

    expect(client.store.getSnapshot().slots[LINK_CONTINUE]?.status).toBe('failed');

    server.serveJson('GET', '/test', 500, { status: 'error' });
    await client.open('/test');

    const snapshot = client.store.getSnapshot();

    expect(snapshot.state.status).toBe('failed');
    expect(snapshot.page?.slots).toHaveLength(1);
  });

  it('failure (a): another page that fails does not show the content of the page before', async () => {
    const { server, client } = await openPage(CONTINUE);

    server.serveJson('GET', '/gone', 404, { status: 'error' });
    await client.open('/gone');

    const snapshot = client.store.getSnapshot();

    expect(snapshot.state.status).toBe('failed');
    expect(snapshot.page).toBeUndefined();
  });

  it.each([
    { answer: 404, slots: undefined },
    { answer: 500, slots: 1 },
  ])('a page that starts on its last answer holds $slots slots after an answer of $answer', async ({ answer, slots }) => {
    const last = () => pageOf(CONTINUE);
    const { server, client } = setup(pageOf(CONTINUE), last);

    server.serveJson('GET', '/kept', answer, { status: 'error' });
    await client.open('/kept');

    expect(client.store.getSnapshot().state.status).toBe('failed');
    expect(client.store.getSnapshot().page?.slots.length).toBe(slots);
  });

  it('a page never shows the one before while its answer is on its way', async () => {
    const { server, client } = await openPage(CONTINUE);

    server.serveJson('GET', '/other', 200, pageOf(HERO));
    const opening = client.open('/other');

    expect(client.store.getSnapshot().page).toBeUndefined();

    await opening;

    expect(slotsOf(client)).toHaveLength(1);
  });

  it('a page starts on its last answer, and the fresh answer replaces it', async () => {
    const { server, client } = setup(pageOf(HERO), () =>
      pageOf(CONTINUE, HERO));
    const opening = client.open('/test');

    expect(server.urls()).toEqual(['/test']);
    expect(slotsOf(client)).toHaveLength(2);

    await opening;

    expect(slotsOf(client)).toHaveLength(1);
  });

  it('a page without an answer the contract can read starts empty', async () => {
    const { client } = setup(pageOf(HERO), () => ({ slots: 'none' }));
    const opening = client.open('/test');

    expect(client.store.getSnapshot().page).toBeUndefined();

    await opening;

    expect(slotsOf(client)).toHaveLength(1);
  });

  it('failure (a): nothing throws out of an interval when the transport rejects', async () => {
    const { server, clock, client } = await openPage('abilities.actions.json');

    server.rejectAll('GET', '/abilities/actions', 'offline');
    server.requests.length = 0;
    clock.advance(5000);
    await settle();

    expect(server.urls()).toEqual(['/abilities/actions']);
    expect(client.store.getSnapshot().slots['/abilities/actions']?.status).toBe('failed');
  });

  it('failure (b): a slower earlier answer that comes after a later one is dropped', async () => {
    const { server, client } = await openPage(CONTINUE);
    const release = server.hold(CONTINUE);

    server.serve('shop.recent.after.json');

    const slow = client.shown();
    const fast = client.shown();

    await fast;
    release();
    await slow;

    expect(slotAt(client, LINK_CONTINUE).components).toEqual(savedSlot('shop.recent.after.json').components);
  });

  it('failure (c): an action kind with no handler gives the problem unknownAction and does not throw', async () => {
    const { client } = await openPage(CONTINUE);
    const result = await client.run({ kind: 'share', target: '/products/2' });

    expect(result.status).toBe('unhandled');
    expect(problemKinds(client)).toContain('unknownAction');
  });

  it('failure (d): a confirm with no confirm handler does not run the action and gives noConfirmHandler', async () => {
    const { server, client } = await openPage(CONTINUE);
    const result = await client.run(actionIn(CONTINUE, '/shop/viewed', '1'));

    expect(result.status).toBe('unhandled');
    expect(server.urls()).toEqual(['/test']);
    expect(problemKinds(client)).toContain('noConfirmHandler');
  });

  it('failure (e): close() while a load is pending drops the answer', async () => {
    const { server, client } = await openPage(CONTINUE);
    const kept = slotAt(client, LINK_CONTINUE);
    const release = server.hold('shop.recent.after.json');
    const pending = client.shown();

    client.close();
    release();
    await pending;

    expect(slotAt(client, LINK_CONTINUE)).toBe(kept);
    expect(client.store.getSnapshot().slots[LINK_CONTINUE]?.status).toBe('ready');

    const second = setup(pageOf(CONTINUE));
    const releasePage = second.server.hold('shop.json');
    const opening = second.client.open('/shop');

    second.client.close();
    releasePage();
    await opening;

    expect(second.client.store.getSnapshot().page).toBeUndefined();
  });

  it('failure (f): a write answer with errors changes nothing; a change is applied once', async () => {
    const { server, client } = await openSaved('shop.lists.new.json');
    const create = actionIn('shop.lists.new.json', '/lists');

    server.serveJson('POST', '/lists', 422, {
      status: 422,
      errors: [{ detail: 'Give the list a name', pointer: '#/name' }],
      change: { changed: ['ShoppingList'] },
    });

    server.serveJson('GET', '/lists/new/Details', 200, findSlot('shop.lists.new.json'));

    const failed = await client.run(create);

    expect(failed.problem?.errors).toEqual([{ detail: 'Give the list a name', pointer: '#/name' }]);
    expect(server.urls()).toEqual(['/test', '/lists']);

    server.serveJson('POST', '/lists', 200, { status: 'ok', change: { changed: ['ShoppingList'] } });
    await client.run(create);

    expect(server.urls().filter((url) => url === '/lists/new/Details')).toHaveLength(1);
  });

  it('a 204 for a slot leaves that slot on the page, empty, and the rest of the page stays', async () => {
    const { server, client } = await openPage(CONTINUE, HERO);
    const hero = slotAt(client, '/shop/featured');

    server.serveJson('GET', LINK_CONTINUE, 204, null);
    await client.applyChange({ changed: ['Viewed'] });

    expect(client.store.getSnapshot().slots[LINK_CONTINUE]?.status).toBe('ready');
    expect(slotAt(client, LINK_CONTINUE).components).toEqual([]);
    expect(client.store.getSnapshot().slots['/shop/featured']?.status).toBe('ready');
    expect(slotAt(client, '/shop/featured')).toBe(hero);
  });
});

describe('the pieces the runtime is made of', () => {
  it('the header Rune-Device is sent in the form the saved answers were asked with', async () => {
    expect(deviceHeader({ screen: 'tv', input: 'dpad' })).toBe(lockRow('shop.tv.json').client);

    expect(deviceHeader({
      screen: 'tv',
      input: 'dpad',
      abilities: ['print', 'share'],
    }))
      .toBe('screen=tv; input=dpad; abilities=print,share');

    const server = createFakeServer();
    const client = createRuneClient({
      transport: server.transport,
      contract,
      clock: createFakeClock(),
      device: { screen: 'tv', input: 'dpad' },
    });

    server.serveJson('GET', '/test', 200, pageOf(CONTINUE));
    await client.open('/test');

    expect(server.requests[0]?.headers['Rune-Device']).toBe('screen=tv; input=dpad');
  });

  it('fetchTransport joins the base address, sends the body as JSON, and reads the answer', async () => {
    const seen: string[] = [];

    const fetchFunction: FetchFunction = async (url, init) => {
      seen.push(`${init.method} ${url} ${init.body ?? '-'} ${init.headers['Rune-Device'] ?? '-'}`);

      return { status: 200, text: async () => '{"status":"ok","n":1.5}' };
    };

    const transport = fetchTransport(fetchFunction, 'https://rune.test/api/v1');
    const answer = await transport({
      method: 'POST',
      url: '/products/2/like',
      body: { value: true },
      headers: { 'Rune-Device': 'screen=tv' },
    });

    expect(seen).toEqual(['POST https://rune.test/api/v1/products/2/like {"value":true} screen=tv']);
    expect(answer.status).toBe(200);
    expect(isRecord(answer.json) && answer.json.status).toBe('ok');
  });

  it('a snapshot is new after every change, and an unsubscribed listener hears no more', () => {
    const store = createPageStore(contract);
    const heard: number[] = [];
    const stop = store.subscribe((snapshot) => {
      heard.push(snapshot.page?.slots.length ?? -1);
    });
    const empty = store.getSnapshot();

    store.setPage(pageOf(CONTINUE, DEPARTMENTS));
    stop();
    store.setPage(pageOf(CONTINUE));

    expect(heard).toEqual([2]);
    expect(store.getSnapshot()).not.toBe(empty);
    expect(empty.page).toBeUndefined();
  });
});

function findSlot(file: string): RuneJson {
  const json = readAnswerFile(file);
  const slots = isRecord(json)
    ? json.slots
    : undefined;
  const first = isList(slots)
    ? slots[0]
    : undefined;

  if (first === undefined)
    throw new Error(`${file} has no slot`);

  return first;
}
