import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it } from 'vitest';
import {
  element,
  firstComponents,
  mountPage,
  pageOf,
  slots,
  unmountAll,
  withProps,
  type Json,
  type Page,
} from './support.ts';

const GROUP = '/abilities/focus#TestGroup/TestTile:item/';
const FIRST = `${GROUP}1`;
const SECOND = `${GROUP}2`;
const THIRD = `${GROUP}3`;
const DIALOG = '/abilities/focus#TestGroup~2';
const INSIDE = '/abilities/focus#TestGroup~2/TestTile:item/4';

afterEach(unmountAll);

// The slot of the focus answer without its dialog (a dialog that is closed).
const withoutDialog = (): Json => firstComponents(slots.focus, 1);

const mountGroup = async (slot: Json = withoutDialog()): Promise<Page> => mountPage(pageOf(slot));

const active = (): string => document.activeElement?.id ?? '';

const attributeOf = (id: string, name: string): string | null => element(id).getAttribute(name);

const holdsFocus = (id: string): boolean => element(id).contains(document.activeElement);

describe('where focus goes', () => {
  it('focus.focusable: focus can land on a component that says so', async () => {
    await mountPage(pageOf(slots.focus));

    expect(attributeOf(INSIDE, 'tabindex')).toBe('0');

    element(INSIDE).focus();

    expect(active()).toBe(INSIDE);
  });

  it('focus.group: the arrow keys move inside the group and Tab leaves it', async () => {
    await mountGroup();

    await userEvent.tab();
    expect(active()).toBe(FIRST);

    // The second tile has order 2: it comes after the third.
    await userEvent.keyboard('{ArrowRight}');
    expect(active()).toBe(THIRD);

    await userEvent.keyboard('{ArrowDown}');
    expect(active()).toBe(SECOND);

    await userEvent.keyboard('{ArrowLeft}');
    expect(active()).toBe(THIRD);

    await userEvent.tab();
    expect(holdsFocus('/abilities/focus#TestGroup')).toBe(false);
  });

  it('focus.group: one member of the group is in the tab order', async () => {
    await mountGroup();

    const stops = [FIRST, SECOND, THIRD].filter((id) => element(id).tabIndex === 0);

    expect(stops).toEqual([FIRST]);
  });

  it('focus.entry: Tab lands on the entry of the group, and the entry is marked', async () => {
    const answer = withProps(withProps(slots.focus, FIRST, { focus: { focusable: true } }), THIRD, {
      focus: { focusable: true, entry: true },
    });

    await mountGroup(firstComponents(answer, 1));
    await userEvent.tab();

    expect(active()).toBe(THIRD);
    expect(attributeOf(THIRD, 'data-rune-entry')).toBe('');
  });

  it('focus.trap: Tab and Shift+Tab stay inside the dialog', async () => {
    await mountPage(pageOf(slots.focus));

    element(INSIDE).focus();
    await userEvent.tab();
    expect(active()).toBe(INSIDE);

    await userEvent.tab({ shift: true });
    expect(active()).toBe(INSIDE);
    expect(holdsFocus(DIALOG)).toBe(true);
  });

  it('focus.restore: closing the dialog puts focus back on the element that had it', async () => {
    const { client } = await mountGroup();

    element(FIRST).focus();
    expect(active()).toBe(FIRST);

    client.store.replaceSlot(slots.focus);
    await expectDialogOpen();
    expect(holdsFocus(DIALOG)).toBe(true);

    client.store.replaceSlot(withoutDialog());
    await expectDialogClosed();
    expect(active()).toBe(FIRST);
  });

  it('focus.order: the order of a component sorts it among its group', async () => {
    await mountGroup();

    expect(attributeOf(SECOND, 'data-rune-order')).toBe('2');

    await userEvent.tab();
    await userEvent.keyboard('{End}');

    expect(active()).toBe(SECOND);
  });
});

async function expectDialogOpen(): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 50);
  });

  expect(document.getElementById(DIALOG)).not.toBeNull();
}

async function expectDialogClosed(): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 50);
  });

  expect(document.getElementById(DIALOG)).toBeNull();
}
