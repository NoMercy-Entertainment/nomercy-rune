// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { purityError } from './check-purity.mjs';

const CONTRACT = 'server/NoMercy.Rune/Contract/Contract.cs';
const CLIENT = 'server/NoMercy.Rune/Pages/ClientInfo.cs';
const MANIFEST = 'reference/answers/rune-contract.json';
const FIXTURE = 'reference/fixtures/dashboard.table-action.json';

const productLines = [
    'NoMercyTV',
    'tv.nomercy.app',
    '@nomercy-entertainment/other-product',
    'namespace NoMercy.Rune; // movie library',
    'const route = "/movies/1";',
    'const route = "/tv/1";',
    'const title = `watch party`;',
    'const label = "Watch list";',
    'public sealed class RadioStationPage;',
    'const selectedYouTubeKey = "intro";',
    'const getNextEpisode = true;',
    'const LibraryItem = true;',
    'const selected_track = true;',
    '{"item-kind":"tv-show"}',
    'const screen = "cast";',
    'const category = "library";',
    'const action = { kind: "play" };',
    'const source = "MediaSource";',
    '{"component":"NMDataTable"}',
];

for (const line of productLines) {
    test(`rejects ${line}`, () => {
        assert.ok(purityError('new-file.txt', line), `Accepted product text: ${line}`);
    });
}

test('preserves publisher identities and general terms', () => {
    const lines = [
        '//  Copyright (c) NoMercy Entertainment',
        'namespace NoMercy.Rune.Engine;',
        'package tv.nomercy.rune.compose',
        '"name": "@nomercy-entertainment/rune-vue"',
        '"author": "NoMercy Entertainment"',
        'https://github.com/NoMercy-Entertainment/nomercy-rune',
        'The library uses the application/problem+json media type.',
        'return records.Cast<object>();',
        'The view shows what the server sent.',
    ];

    for (const line of lines) assert.equal(purityError('new-file.txt', line), undefined, line);
});

test('preserves the documented compatibility terms in the files that use them', () => {
    assert.equal(purityError(CONTRACT, 'public IReadOnlyList<MediaSource>? Sources { get; init; }'), undefined);
    assert.equal(purityError(MANIFEST, '"type": "list<MediaSource>"'), undefined);
    assert.equal(purityError(FIXTURE, '"component": "NMDataTable"'), undefined);
    assert.equal(purityError(CLIENT, '    Cast,'), undefined);
    assert.equal(purityError(CONTRACT, '/// The "play" action.'), undefined);
    assert.ok(purityError(CONTRACT, 'public MediaSource MovieSource { get; init; }'));
    assert.ok(purityError(FIXTURE, '"component": "NMDataTable", "title": "movie"'));
});
