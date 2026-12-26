import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import {
  element,
  mountPage,
  pageOf,
  slots,
  unmountAll,
  withProps,
} from './support.ts';

const TILE = '/abilities/accessibility#TestTile:item/1';
const tileSays = (key: string) => withProps(slots.accessibility, TILE, { title: { key } });

const pageWithWords = (key: string) => ({
  key: ['test'],
  slots: [tileSays(key)],
  words: { language: 'nl', texts: { Close: 'Sluiten' } },
});

const closeTile = tileSays('Close');
const pageWithoutWords = pageOf(closeTile);

afterEach(unmountAll);

describe('a text on the page', () => {
  it('is the word the server sent, not the app\'s own', async () => {
    await mountPage(pageWithWords('Close'));

    expect(element(TILE).textContent).toContain('Sluiten');
  });

  it('is the app\'s own word when the server sent none', async () => {
    await mountPage(pageWithoutWords);

    expect(element(TILE).textContent).toContain('t:Close');
  });

  it('is drawn again when a later answer brings the word', async () => {
    const { client } = await mountPage(pageWithoutWords);

    client.store.words.take({ language: 'nl', texts: { Close: 'Sluiten' } });
    await flushPromises();

    expect(element(TILE).textContent).toContain('Sluiten');
  });
});
