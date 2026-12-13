import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Timers } from '../src/plugin.ts';
import { fakeTimers } from '../src/testing.ts';
import {
  element,
  mountPage,
  pageOf,
  slots,
  unmountAll,
  settle,
  withProps,
  type Page,
} from './support.ts';

const TILE = '/abilities/interactions#TestTile:item/1';
const DELETE_ITEM = { method: 'DELETE', url: '/abilities/items/1' } as const;
const WRITE = { 'DELETE /abilities/items/1': { status: 200, json: { status: 'ok' } } } as const;

// The tile has every trigger. Each test does the gesture and reads which trigger ran.
async function mountTile(answer = slots.interactions, timers?: Timers): Promise<Page> {
  const page = await mountPage(pageOf(answer), WRITE, undefined, timers);

  await vi.waitFor(() => {
    expect(page.triggers).toContain('visible');
  });

  page.triggers.length = 0;

  return page;
}

const deleteRequests = (page: Page): number =>
  page.requests.filter((request) =>
    request.method === DELETE_ITEM.method && request.url === DELETE_ITEM.url).length;

const pointer = (type: string, x: number): PointerEvent => new PointerEvent(type, {
  bubbles: true,
  clientX: x,
  clientY: 10,
  pointerId: 1,
});

afterEach(unmountAll);

describe('the triggers of a component', () => {
  it('on: a component with two triggers in its map runs the action of each', async () => {
    const go = { kind: 'navigate', target: '/abilities' } as const;
    const answer = withProps(slots.interactions, TILE, { on: { press: go, secondary: go } });
    const page = await mountPage(pageOf(answer), WRITE);

    await userEvent.click(element(TILE));
    await userEvent.click(element(TILE), { button: 'right' });

    expect(page.triggers).toEqual(['press', 'secondary']);
  });

  it('trigger.press: a click runs the action', async () => {
    const page = await mountTile();

    await userEvent.click(element(TILE));

    expect(page.triggers).toContain('press');
  });

  it('trigger.press: Enter runs the action on an element that is not a button', async () => {
    const page = await mountTile();

    await userEvent.tab();
    page.triggers.length = 0;
    await userEvent.keyboard('{Enter}');

    expect(page.triggers).toEqual(['press']);
  });

  it('trigger.press: Space runs the action on an element that is not a button', async () => {
    const page = await mountTile();

    await userEvent.tab();
    page.triggers.length = 0;
    await userEvent.keyboard(' ');

    expect(page.triggers).toEqual(['press']);
  });

  it('trigger.longPress: a pointer held for the time runs the action, a short one does not', async () => {
    const time = fakeTimers();
    const page = await mountTile(slots.interactions, time.timers);
    const tile = element(TILE);

    tile.dispatchEvent(pointer('pointerdown', 50));
    tile.dispatchEvent(pointer('pointerup', 50));
    time.advance(1000);
    await settle();

    expect(page.triggers).not.toContain('longPress');

    tile.dispatchEvent(pointer('pointerdown', 50));
    time.advance(39);
    await settle();

    expect(page.triggers).not.toContain('longPress');

    time.advance(1);

    await vi.waitFor(() => {
      expect(page.triggers).toContain('longPress');
    });

    tile.dispatchEvent(pointer('pointerup', 50));
  });

  it('trigger.secondary: a right click runs the action', async () => {
    const page = await mountTile();

    await userEvent.click(element(TILE), { button: 'right' });

    expect(page.triggers).toContain('secondary');
  });

  it('trigger.focus: focus arriving runs the action', async () => {
    const page = await mountTile();

    await userEvent.tab();

    expect(page.triggers).toEqual(['focus']);
  });

  it('trigger.blur: focus leaving runs the action', async () => {
    const page = await mountTile();

    await userEvent.tab();
    page.triggers.length = 0;
    element(TILE).blur();

    expect(page.triggers).toEqual(['blur']);
  });

  it('trigger.hover: the pointer resting on it runs the action', async () => {
    const page = await mountTile();

    await userEvent.unhover(element(TILE));
    page.triggers.length = 0;
    await userEvent.hover(element(TILE));

    expect(page.triggers).toEqual(['hover']);
  });

  it('trigger.visible: it runs once when the component scrolls into view', async () => {
    const page = await mountPage(pageOf(slots.interactions), WRITE);

    await vi.waitFor(() => {
      expect(page.triggers).toContain('visible');
    });

    // A later trigger (the sentinel) proves the observers have reported; "visible" must not have run again.
    document.querySelector('[data-sentinel]')?.scrollIntoView();

    await vi.waitFor(() => {
      expect(page.triggers).toContain('nearEnd');
    });

    expect(page.triggers.filter((trigger) => trigger === 'visible')).toHaveLength(1);
  });

  it('trigger.nearEnd: it runs when the sentinel at the end of a list scrolls near', async () => {
    const page = await mountTile();
    const sentinel = document.querySelector('[data-sentinel]');

    await settle();

    expect(page.triggers).not.toContain('nearEnd');

    sentinel?.scrollIntoView();

    await vi.waitFor(() => {
      expect(page.triggers).toContain('nearEnd');
    });
  });

  it('trigger.drag: dragging the component runs the action', async () => {
    const page = await mountTile();
    const tile = element(TILE);

    expect(tile.getAttribute('draggable')).toBe('true');

    tile.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: new DataTransfer() }));

    expect(page.triggers).toContain('drag');
  });

  it('trigger.drop: dropping on the component runs the action', async () => {
    const page = await mountTile();
    const tile = element(TILE);

    tile.dispatchEvent(new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      dataTransfer: new DataTransfer(),
    }));

    tile.dispatchEvent(new DragEvent('drop', {
      bubbles: true,
      cancelable: true,
      dataTransfer: new DataTransfer(),
    }));

    expect(page.triggers).toContain('drop');
  });

  it('trigger.key: the named key runs the action', async () => {
    const page = await mountTile();

    await userEvent.tab();
    await userEvent.keyboard('{Enter}');

    expect(deleteRequests(page)).toBe(0);

    await userEvent.keyboard('{Delete}');

    await vi.waitFor(() => {
      expect(deleteRequests(page)).toBe(1);
    });
  });

  it('trigger.swipe: a travel over the threshold in the direction runs the action', async () => {
    const page = await mountTile();
    const tile = element(TILE);

    tile.dispatchEvent(pointer('pointerdown', 200));
    tile.dispatchEvent(pointer('pointerup', 190));
    tile.dispatchEvent(pointer('pointerdown', 200));
    tile.dispatchEvent(pointer('pointerup', 320));
    await settle();

    expect(deleteRequests(page)).toBe(0);

    tile.dispatchEvent(pointer('pointerdown', 200));
    tile.dispatchEvent(pointer('pointerup', 80));

    await vi.waitFor(() => {
      expect(deleteRequests(page)).toBe(1);
    });
  });

  it('a11y.disabled: a disabled component runs no trigger', async () => {
    const answer = withProps(slots.interactions, TILE, { a11y: { label: 'First tile', disabled: true } });
    const page = await mountPage(pageOf(answer), WRITE);

    await userEvent.click(element(TILE));
    await userEvent.keyboard('{Enter}');
    await settle();

    expect(page.triggers).toEqual([]);
    expect(element(TILE).getAttribute('aria-disabled')).toBe('true');
  });
});
