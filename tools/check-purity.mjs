// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Rune is a library for any app: no file of this repo may lean on one product.
// It fails on a namespace of the NoMercy server or kit, a media word, or a private network address.
//
// Usage: node check-purity.mjs [repo folder]   (default: this repo)
// Reads every file git tracks, except this file and binaries. Prints the counts and every failure. Exit 1 on a failure.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2] ?? dirname(dirname(fileURLToPath(import.meta.url)));
const SELF = 'tools/check-purity.mjs';
const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|jar|zip|keystore)$/i;

const RULES = [
    { name: 'a NoMercy server or kit namespace', pattern: /\bNoMercy\.(Api|Data|Database|Kit)\b/ },
    {
        name: 'a media word',
        pattern: /\b(movies?|tv ?shows?|episodes?|seasons?|library items?|albums?|tracks?|artists?|anime|watch progress)\b/i,
    },
    {
        name: 'a private network address',
        pattern: /\b(10\.\d{1,3}|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/,
    },
];

const files = execFileSync('git', ['-C', root, 'ls-files'], { encoding: 'utf8' })
    .split('\n')
    .filter(file => file.length > 0 && file !== SELF && !BINARY.test(file));
const failures = [];

for (const file of files) {
    const lines = readFileSync(join(root, file), 'utf8').split(/\r\n|\r|\n/);

    lines.forEach((line, index) => {
        const broken = RULES.find(rule => rule.pattern.test(line));
        if (broken) failures.push(`${file}:${index + 1}: ${broken.name}: ${line.trim().slice(0, 120)}`);
    });
}

const byFile = new Set(failures.map(failure => failure.split(':')[0]));

console.log(`files: ${files.length}; failures: ${failures.length} in ${byFile.size} files`);
for (const failure of failures) console.log('FAIL ' + failure);
process.exit(failures.length ? 1 : 0);
