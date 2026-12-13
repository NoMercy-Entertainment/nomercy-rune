// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Rune is a library for any app: no file of this repo may lean on one product.
// It fails on a namespace of the NoMercy server or kit, the product name, a media word or name,
// a Guid forced on the user id, or a private network address.
//
// Usage: node check-purity.mjs [repo folder]   (default: this repo)
// Reads every file git tracks, except the checks that name what they look for, and binaries.
// Prints the counts and every failure. Exit 1 on a failure.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2] ?? dirname(dirname(fileURLToPath(import.meta.url)));
const CHECKS = new Set(['tools/check-purity.mjs', 'tools/check-engine-is-generic.mjs']);
const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|jar|zip|keystore)$/i;
const MEDIA = 'movie|episode|season|album|track|artist|playlist|music|video|media|optical';
const MEDIA_NAME = new RegExp(`\\b(${MEDIA.replace(/(\w)(\w*)/g, (_, first, rest) => `[${first}${first.toUpperCase()}]${rest}`)})[A-Z]`);

const RULES = [
    { name: 'a NoMercy server or kit namespace', pattern: /\bNoMercy\.(Api|Data|Database|Kit)\b/ },
    { name: 'the product name', pattern: /\bNoMercy\b(?![. -]?(Rune|Entertainment)\b)/ },
    {
        name: 'a media word',
        pattern:
            /\b(movies?|tv ?shows?|episodes?|seasons?|library items?|albums?|tracks?|artists?|anime|watch progress|music|playlists?|songs?|videos?|posters?|backdrops?|genres?|subtitles?|media ?servers?|add (a )?librar(y|ies))\b/i,
    },
    { name: 'a media name in code', pattern: MEDIA_NAME },
    { name: 'a Guid as the user id', pattern: /\b(ToUser|Account)\(Guid\b|\bGuid\??\s+userId\b/ },
    {
        name: 'a private network address',
        pattern: /\b(10\.\d{1,3}|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/,
    },
];

const files = execFileSync('git', ['-C', root, 'ls-files'], { encoding: 'utf8' })
    .split('\n')
    .filter(file => file.length > 0 && !CHECKS.has(file) && !BINARY.test(file));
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
