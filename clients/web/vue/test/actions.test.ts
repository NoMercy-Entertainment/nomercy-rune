import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  element,
  mountPage,
  pageOf,
  slots,
  unmountAll,
  settle,
  withProps,
  type Json,
  type Page,
} from './support.ts';

const TILE = '/abilities/actions#TestTile:item/1';
const WRITE = { 'DELETE /abilities/items/1': { status: 200, json: { status: 'ok' } } } as const;

const OPEN = {
  id: 'open',
  title: 'More info',
  action: { kind: 'navigate', target: '/abilities' },
} as const satisfies Json;
const DELETE = {
  id: 'delete',
  title: 'Remove',
  isDestructive: true,
  key: 'delete',
  action: {
    kind: 'request',
    target: '/abilities/items/1',
    method: 'DELETE',
  },
} as const satisfies Json;

afterEach(unmountAll);

const mountActions = async (change: Readonly<Record<string, Json>> = {}): Promise<Page> => {
  const answer = withProps(slots.actions, TILE, change);

  return mountPage(pageOf(answer), WRITE);
};

const button = (id: string): HTMLButtonElement => {
  const found = document.querySelector<HTMLButtonElement>(`[data-id="${id}"]`);

  if (found === null)
    throw new Error(`no button ${id}`);

  return found;
};

const deletes = (page: Page): number =>
  page.requests.filter((request) => request.method === 'DELETE').length;

describe('the buttons of a component', () => {
  it('actions.isDisabled: a disabled button says so, and a click does not run it', async () => {
    const page = await mountPage(pageOf(slots.actions), WRITE);

    expect(button('open').disabled).toBe(true);
    expect(button('open').getAttribute('aria-disabled')).toBe('true');
    expect(button('delete').disabled).toBe(false);
    expect(button('delete').hasAttribute('aria-disabled')).toBe(false);

    button('open').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();

    expect(page.triggers).toEqual([]);
  });

  it('actions.isDisabled: the key of a disabled button does not run it', async () => {
    const page = await mountActions({ actions: [OPEN, { ...DELETE, isDisabled: true }] });

    button('delete').removeAttribute('disabled');
    element(TILE).dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    await settle();

    expect(deletes(page)).toBe(0);
    expect(button('delete').getAttribute('aria-disabled')).toBe('true');
  });

  it('actions.key: the key runs the button, and the button names the key', async () => {
    const page = await mountPage(pageOf(slots.actions), WRITE);

    expect(button('delete').getAttribute('aria-keyshortcuts')).toBe('delete');
    expect(button('open').hasAttribute('aria-keyshortcuts')).toBe(false);

    button('delete').focus();
    await userEvent.keyboard('{Delete}');

    await vi.waitFor(() => {
      expect(deletes(page)).toBe(1);
    });
  });

  it('actions.key: a key typed in a text field does not run the button', async () => {
    const page = await mountPage(pageOf(slots.actions), WRITE);
    const field = document.createElement('input');

    element(TILE).append(field);
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    await settle();

    expect(deletes(page)).toBe(0);
  });

  it('actions: a click runs the button once', async () => {
    const page = await mountPage(pageOf(slots.actions), WRITE);

    await userEvent.click(button('delete'));

    await vi.waitFor(() => {
      expect(deletes(page)).toBe(1);
    });
  });
});

describe('the menu of a component', () => {
  const menuOf = async (): Promise<Page> => mountActions({ actions: [], menu: [OPEN, DELETE] });

  const opener = (): HTMLElement => {
    const found = document.querySelector<HTMLElement>('[data-menu]');

    if (found === null)
      throw new Error('no menu button');

    return found;
  };

  const items = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];

  it('menu: the opener says it opens a menu and whether it is open', async () => {
    await menuOf();

    expect(opener().getAttribute('aria-haspopup')).toBe('menu');
    expect(opener().getAttribute('aria-expanded')).toBe('false');
    expect(items()).toHaveLength(0);

    await userEvent.click(opener());

    expect(opener().getAttribute('aria-expanded')).toBe('true');
    expect(items().map((item) => item.dataset.id)).toEqual(['open', 'delete']);
  });

  it('menu: the arrow keys move between the items, and Escape closes it and puts focus back', async () => {
    await menuOf();
    await userEvent.click(opener());

    const [first, second] = items();

    first?.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(second);

    await userEvent.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(first);

    await userEvent.keyboard('{Escape}');

    expect(items()).toHaveLength(0);
    expect(opener().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(opener());
  });

  it('menu: an item runs its action and closes the menu', async () => {
    const page = await menuOf();

    await userEvent.click(opener());
    await userEvent.click(button('delete'));

    await vi.waitFor(() => {
      expect(deletes(page)).toBe(1);
    });

    expect(items()).toHaveLength(0);
  });

  it('menu: a disabled item is marked, does not run, and the arrow keys skip it', async () => {
    const page = await mountActions({
      actions: [],
      menu: [OPEN, { ...DELETE, isDisabled: true }, { ...OPEN, id: 'third' }],
    });

    await userEvent.click(opener());

    expect(button('delete').getAttribute('aria-disabled')).toBe('true');

    button('open').focus();
    await userEvent.keyboard('{ArrowDown}');

    expect(document.activeElement).toBe(button('third'));
    expect(deletes(page)).toBe(0);
  });
});
