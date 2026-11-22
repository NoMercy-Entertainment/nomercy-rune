// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// The engine knows no component. A component of the NoMercy set is written in reference/components/,
// and the engine never names it: not in code, not in a comment.
//
// Usage: node check-engine-is-generic.mjs <engine folder>
//
// The names come from the file names in reference/components/, so nobody keeps a list.
// A line fails when it holds one of them as a whole word, or Icons., or PlayActions, or "play".
// The base of every component (Component) is the engine's own. List is also the .NET collection: it fails
// only as Component.List or NMList.
// Prints the counts and every failure. Exit code 1 on a failure.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2];
const COMPONENTS = join(dirname(dirname(fileURLToPath(import.meta.url))), 'reference', 'components');
const SHARED = new Set(['List']);

const names = readdirSync(COMPONENTS)
    .filter(name => name.endsWith('.cs'))
    .map(name => name.slice(0, -3))
    .filter(name => name !== 'Component')
    .sort();
const patterns = [
    ...names.map(name => new RegExp(SHARED.has(name) ? `\\bComponent\\.${name}\\b|\\bNM${name}\\b` : `\\b${name}\\b`)),
    /\bIcons\./,
    /\bPlayActions\b/,
    /"play"/,
];

const files = readdirSync(root, { recursive: true })
    .map(name => name.replaceAll('\\', '/'))
    .filter(name => name.endsWith('.cs') && !name.split('/').includes('obj') && !name.split('/').includes('bin'))
    .sort();
const failures = [];

for (const file of files) {
    const lines = readFileSync(join(root, file), 'utf8').split(/\r\n|\r|\n/);
    lines.forEach((line, index) => {
        if (patterns.some(pattern => pattern.test(line))) {
            failures.push(`${relative(root, join(root, file))}:${index + 1}: ${line.trim()}`);
        }
    });
}

console.log(`files: ${files.length}; names looked for: ${patterns.length}; failures: ${failures.length}`);
for (const failure of failures) console.log('FAIL ' + failure);
process.exit(failures.length ? 1 : 0);
