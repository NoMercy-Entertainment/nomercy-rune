// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { describe, expect, it, vi } from 'vitest';
import { createPageStore, createWordTable, type RuneJson } from '../src/index.ts';
import { referenceContract } from './support.ts';

const NEW_IN_CATEGORY = 'New in {category}';
const PRODUCTS_KEY = 'products';
const DUTCH = {
  language: 'nl',
  texts: {
    [NEW_IN_CATEGORY]: 'Nieuw in {category}',
    products_one: '{count} product',
    products_other: '{count} producten',
  },
};

const pageWith = (words: RuneJson): RuneJson => ({
  key: ['test'],
  slots: [],
  words,
});

describe('the words a server sends with its answers', () => {
  it('fills the values of a word', () => {
    const words = createWordTable();

    words.take(DUTCH);

    expect(words.say({ key: NEW_IN_CATEGORY, values: { category: 'Tuin' } })).toBe('Nieuw in Tuin');
  });

  it('takes the form of a counted word', () => {
    const words = createWordTable();

    words.take(DUTCH);

    expect(words.say({ key: PRODUCTS_KEY, values: { count: 1 } })).toBe('1 product');
    expect(words.say({ key: PRODUCTS_KEY, values: { count: 3 } })).toBe('3 producten');
  });

  it('says nothing for a key the server did not send', () => {
    const words = createWordTable();

    words.take(DUTCH);

    expect(words.say({ key: 'Unknown' })).toBeUndefined();
    expect(words.say('Garden lamp')).toBe('Garden lamp');
  });

  it('keeps the words of the page before, and drops those of another language', () => {
    const words = createWordTable();

    words.take(DUTCH);
    words.take({ language: 'nl', texts: { Close: 'Sluiten' } });

    expect(words.say({ key: PRODUCTS_KEY, values: { count: 1 } })).toBe('1 product');

    words.take({ language: 'en', texts: {} });

    expect(words.say({ key: 'Close' })).toBeUndefined();
  });

  it('are there before the page is shown', () => {
    const store = createPageStore(referenceContract());
    const seen = vi.fn(() => store.words.say({ key: 'Close' }));

    store.subscribe(seen);
    store.setPage(pageWith({ language: 'nl', texts: { Close: 'Sluiten' } }));

    expect(seen).toHaveReturnedWith('Sluiten');
    expect(store.getSnapshot().problems).toEqual([]);
  });
});
