import type { ActionData } from '@nomercy-entertainment/rune';
import { afterEach, describe, expect, it } from 'vitest';

import {
  CLOSE_DRAWER_KIND,
  closeDrawer,
  handleDrawerActions,
  isDrawerOpen,
  OPEN_DRAWER_KIND,
} from '../src/index.ts';

const ID = '/area/default#details';

type Handler = (action: ActionData) => void;

function fakeClient() {
  const handlers = new Map<string, Handler>();

  return {
    handlers,
    client: { onAction: (kind: string, handler: Handler) => void handlers.set(kind, handler) },
  };
}

function run(handlers: Map<string, Handler>, kind: string): void {
  handlers.get(kind)?.({ kind, target: ID });
}

afterEach(() => closeDrawer(ID));

describe('handleDrawerActions', () => {
  it('registers the open and the close kind', () => {
    const { client, handlers } = fakeClient();

    handleDrawerActions(client);

    expect([...handlers.keys()].sort()).toEqual([CLOSE_DRAWER_KIND, OPEN_DRAWER_KIND].sort());
  });

  it('opens and shuts the drawer the target names', () => {
    const { client, handlers } = fakeClient();

    handleDrawerActions(client);
    run(handlers, OPEN_DRAWER_KIND);
    expect(isDrawerOpen(ID)).toBe(true);

    run(handlers, CLOSE_DRAWER_KIND);
    expect(isDrawerOpen(ID)).toBe(false);
  });
});
