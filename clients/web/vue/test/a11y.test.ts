import { afterEach, describe, expect, it } from 'vitest';
import { element, mountPage, pageOf, slots, unmountAll } from './support.ts';

const ID = '/abilities/accessibility#';
const FIRST = `${ID}TestTile:item/1`;
const HEADING = `${ID}heading`;
const STATUS = `${ID}TestTile:item/3`;
const LINK = `${ID}TestTile:item/4`;
const STATES = `${ID}TestTile:item/5`;

async function mountA11y(): Promise<void> {
  await mountPage(pageOf(slots.accessibility));
}

const attribute = (id: string, name: string): string | null => element(id).getAttribute(name);

afterEach(unmountAll);

describe('what a screen reader is told', () => {
  it('a11y.role: the role is on the element, in the form ARIA reads', async () => {
    await mountA11y();

    expect(attribute(FIRST, 'role')).toBe('button');
    expect(attribute(HEADING, 'role')).toBe('heading');
    expect(attribute(STATUS, 'role')).toBe('status');
    expect(attribute(LINK, 'role')).toBe('link');
  });

  it('a11y.label: the label goes through translate', async () => {
    await mountA11y();

    expect(attribute(FIRST, 'aria-label')).toBe('t:Add library');
  });

  it('a11y.description: the description goes through translate', async () => {
    await mountA11y();

    expect(attribute(FIRST, 'aria-description')).toBe('t:Ask the server owner to add a library.');
  });

  it('a11y.level: the heading level is on the element', async () => {
    await mountA11y();

    expect(attribute(HEADING, 'aria-level')).toBe('2');
  });

  it('a11y.selected: the selected state is on the element', async () => {
    await mountA11y();

    expect(attribute(FIRST, 'aria-selected')).toBe('true');
  });

  it('a11y.checked: the checked state is on the element', async () => {
    await mountA11y();

    expect(attribute(STATES, 'aria-checked')).toBe('true');
  });

  it('a11y.expanded: a state that is false is still on the element', async () => {
    await mountA11y();

    expect(attribute(STATES, 'aria-expanded')).toBe('false');
  });

  it('a11y.disabled: the disabled state is on the element', async () => {
    await mountA11y();

    expect(attribute(STATES, 'aria-disabled')).toBe('true');
  });

  it('a11y.busy: the busy state is on the element', async () => {
    await mountA11y();

    expect(attribute(STATES, 'aria-busy')).toBe('true');
  });

  it('a11y.current: the current state is on the element', async () => {
    await mountA11y();

    expect(attribute(STATES, 'aria-current')).toBe('true');
  });

  it('a11y.hidden: the hidden state is on the element', async () => {
    await mountA11y();

    expect(attribute(STATES, 'aria-hidden')).toBe('true');
  });

  it('a11y.live: the live setting is on the element', async () => {
    await mountA11y();

    expect(attribute(STATUS, 'aria-live')).toBe('polite');
  });

  it('a11y.labelledBy: the name of another component points at its element', async () => {
    await mountA11y();

    const target = attribute(LINK, 'aria-labelledby');

    expect(target).toBe(HEADING);
    expect(document.getElementById(target ?? '')).toBe(element(HEADING));
  });

  it('a11y.role: a component without a state has no state attribute', async () => {
    await mountA11y();

    expect(attribute(HEADING, 'aria-expanded')).toBeNull();
    expect(attribute(HEADING, 'aria-checked')).toBeNull();
  });
});
