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

const DUTCH = {
  language: 'nl',
  texts: {
    'Latest in {library}': 'Nieuw in {library}',
    tracks_one: '{count} nummer',
    tracks_other: '{count} nummers',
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

    expect(words.say({ key: 'Latest in {library}', values: { library: 'Films' } })).toBe('Nieuw in Films');
  });

  it('takes the form of a counted word', () => {
    const words = createWordTable();

    words.take(DUTCH);

    expect(words.say({ key: 'tracks', values: { count: 1 } })).toBe('1 nummer');
    expect(words.say({ key: 'tracks', values: { count: 3 } })).toBe('3 nummers');
  });

  it('says nothing for a key the server did not send', () => {
    const words = createWordTable();

    words.take(DUTCH);

    expect(words.say({ key: 'Unknown' })).toBeUndefined();
    expect(words.say('The Matrix')).toBe('The Matrix');
  });

  it('keeps the words of the page before, and drops those of another language', () => {
    const words = createWordTable();

    words.take(DUTCH);
    words.take({ language: 'nl', texts: { Close: 'Sluiten' } });

    expect(words.say({ key: 'tracks', values: { count: 1 } })).toBe('1 nummer');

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
