import { afterEach, describe, expect, it } from 'vitest';

import { closeDrawer, isDrawerOpen, openDrawer } from '../src/index.ts';

const FIRST = 'settings-drawer';
const SECOND = 'filter-drawer';

afterEach(() => {
  closeDrawer(FIRST);
  closeDrawer(SECOND);
});

describe('the drawer state', () => {
  it('starts shut for an id nobody opened', () => {
    expect(isDrawerOpen(FIRST)).toBe(false);
  });

  it('opens and closes one drawer without touching another', () => {
    openDrawer(FIRST);
    openDrawer(SECOND);
    closeDrawer(SECOND);

    expect(isDrawerOpen(FIRST)).toBe(true);
    expect(isDrawerOpen(SECOND)).toBe(false);
  });

  it('takes a second open and a close of a shut drawer as no change', () => {
    openDrawer(FIRST);
    openDrawer(FIRST);
    closeDrawer(FIRST);
    closeDrawer(FIRST);

    expect(isDrawerOpen(FIRST)).toBe(false);
  });
});
