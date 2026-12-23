import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserShareHost } from '../src/index.ts';
import { mountPage, pageOf, settle, slots, unmountAll, withProps, type Json } from './support.ts';

const TILE = '/abilities/actions#TestTile:item/1';
const SHARE = { kind: 'share', target: 'https://example.com/item/1' } as const satisfies Json;
const OPEN = {
  id: 'open',
  title: 'More info',
  action: { kind: 'navigate', target: '/abilities' },
} as const satisfies Json;
const COPY = {
  id: 'copy',
  title: 'Share',
  action: SHARE,
} as const satisfies Json;
const MORE = {
  id: 'more',
  title: 'More',
  action: {
    kind: 'menu',
    target: '',
    items: [OPEN, COPY],
  },
} as const satisfies Json;

afterEach(unmountAll);

const withMore = withProps(slots.actions, TILE, { actions: [MORE] });
const mountMenu = async () => mountPage(pageOf(withMore));

const choose = (id: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(`[data-action-menu] [data-id="${id}"]`);

  if (found === null)
    throw new Error(`no menu item ${id}`);

  return found;
};

describe('the browser share', () => {
  it('uses the native share when the browser has one', async () => {
    const share = vi.fn(async (_data: { url: string }) => undefined);
    const host = browserShareHost({ share });

    await host.share?.('https://example.com/item/1');

    expect(share).toHaveBeenCalledWith({ url: 'https://example.com/item/1' });
  });

  it('copies to the clipboard when the browser has no native share', async () => {
    const writeText = vi.fn(async (_text: string) => undefined);
    const host = browserShareHost({ clipboard: { writeText } });

    expect(host.share).toBeUndefined();

    await host.copy?.('https://example.com/item/1');

    expect(writeText).toHaveBeenCalledWith('https://example.com/item/1');
  });

  it('shares nothing and does not throw where there is no navigator, as in node or SSR', () => {
    vi.stubGlobal('navigator', undefined);

    try {
      const host = browserShareHost();

      expect(host.share).toBeUndefined();
      expect(host.copy).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('the menu action', () => {
  it('opens a menu of its items and puts focus on the first one', async () => {
    const page = await mountMenu();

    expect(page.client.canRun(MORE.action)).toBe(true);
    expect(document.querySelector('[data-action-menu]')).toBeNull();

    document.querySelector<HTMLElement>('[data-id="more"]')?.click();
    await settle();

    const list = document.querySelector('[data-action-menu]');

    expect(list?.getAttribute('role')).toBe('menu');
    expect(list?.querySelectorAll('[role="menuitem"]')).toHaveLength(2);
    expect(document.activeElement).toBe(choose('open'));
  });

  it('moves between the items with the arrow keys and closes on Escape', async () => {
    await mountMenu();

    document.querySelector<HTMLElement>('[data-id="more"]')?.click();
    await settle();
    await userEvent.keyboard('{ArrowDown}');

    expect(document.activeElement).toBe(choose('copy'));

    await userEvent.keyboard('{ArrowUp}');

    expect(document.activeElement).toBe(choose('open'));

    await userEvent.keyboard('{Escape}');
    await settle();

    expect(document.querySelector('[data-action-menu]')).toBeNull();
  });

  it('Escape puts focus back on the button that opened the menu, also the second one', async () => {
    const other = { ...MORE, id: 'other' } as const satisfies Json;

    const page = withProps(slots.actions, TILE, { actions: [MORE, other] });

    await mountPage(pageOf(page));

    const button = (id: string): HTMLElement => {
      const found = document.querySelector<HTMLElement>(`[data-id="${id}"]`);

      if (found === null)
        throw new Error(`no button ${id}`);

      return found;
    };

    await userEvent.click(button('more'));
    await settle();
    await userEvent.keyboard('{Escape}');
    await settle();

    expect(document.activeElement).toBe(button('more'));

    await userEvent.click(button('other'));
    await settle();
    await userEvent.keyboard('{Escape}');
    await settle();

    expect(document.activeElement).toBe(button('other'));
  });

  it('an item that is a menu shows its own list in place of the first one', async () => {
    const lists = { ...MORE, id: 'lists' } as const satisfies Json;
    const outer = {
      ...MORE,
      action: { ...MORE.action, items: [lists] },
    } as const satisfies Json;
    const withLists = withProps(slots.actions, TILE, { actions: [outer] });

    await mountPage(pageOf(withLists));

    document.querySelector<HTMLElement>('[data-id="more"]')?.click();
    await settle();
    choose('lists').click();
    await settle();

    expect(document.querySelectorAll('[role="menuitem"]')).toHaveLength(2);
    expect(document.activeElement).toBe(choose('open'));
  });

  it('an item runs its own action and closes the menu', async () => {
    const page = await mountMenu();

    document.querySelector<HTMLElement>('[data-id="more"]')?.click();
    await settle();
    choose('open').click();
    await settle();

    expect(page.triggers).toEqual(['press']);
    expect(document.querySelector('[data-action-menu]')).toBeNull();
  });
});
