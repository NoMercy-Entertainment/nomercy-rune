// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// The engine knows no component and no product. An app writes its components (examples/shop/Components,
// tests/components), and the engine never names them: not in code, not in a comment. It names no product word either.
//
// Usage: node check-engine-is-generic.mjs <engine folder>
//
// The names come from the file names in those folders, so nobody keeps a list.
// A line fails when it holds one of them as a whole word, or a product word of the shop,
// or a name that starts with Nm or NM, or NM-. The 7-line license header is not read for NoMercy.
// Prints the counts and every failure. Exit code 1 on a failure.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2];
const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
const COMPONENTS = [join(REPO, 'examples', 'shop', 'Components'), join(REPO, 'tests', 'components')];
const HEADER_LINES = 7;
// Words of the shop that the engine never writes, whole words, any case.
const PRODUCT_WORDS = ['shop', 'cart', 'wishlist', 'storefront', 'department'];

const names = COMPONENTS.flatMap(folder => readdirSync(folder))
    .filter(name => name.endsWith('.cs'))
    .map(name => name.slice(0, -3))
    .sort();
const patterns = [
    ...names.map(name => new RegExp(`\\b${name}\\b`)),
    ...PRODUCT_WORDS.map(word => new RegExp(`\\b${word}\\b`, 'i')),
    /\bN[mM][A-Z]/,
    /\bNM-/,
];
const NOMERCY = /\bNoMercy\b(?!\.Rune)/;

const files = readdirSync(root, { recursive: true })
    .map(name => name.replaceAll('\\', '/'))
    .filter(name => name.endsWith('.cs') && !name.split('/').includes('obj') && !name.split('/').includes('bin'))
    .sort();
const failures = [];

for (const file of files) {
    const lines = readFileSync(join(root, file), 'utf8').split(/\r\n|\r|\n/);
    lines.forEach((line, index) => {
        if (patterns.some(pattern => pattern.test(line)) || (index >= HEADER_LINES && NOMERCY.test(line))) {
            failures.push(`${relative(root, join(root, file))}:${index + 1}: ${line.trim()}`);
        }
    });
}

console.log(`files: ${files.length}; names looked for: ${patterns.length}; failures: ${failures.length}`);
for (const failure of failures) console.log('FAIL ' + failure);
process.exit(failures.length ? 1 : 0);
