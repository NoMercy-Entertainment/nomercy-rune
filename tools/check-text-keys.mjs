// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Every text key the server sends must be in the translation table it sends.
//
// Usage: node check-text-keys.mjs <answers folder> <translations json>
//
// A text on the wire is { "key": ..., "values": {...} }. For each one:
//   - the key must be in the table of the translations file
//   - every {word} in the key must have a value, and every value must have a {word}
//   - the translated text must use the same {words} as the key
// Prints the counts and every failure. Exit code 1 on a failure.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [answers, tableFile] = process.argv.slice(2);
const table = JSON.parse(readFileSync(tableFile, 'utf8')).texts;
const found = new Map(); // key -> the files that send it
const failures = [];

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const wordsOf = text => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]))].sort();
const sameList = (one, other) => one.length === other.length && one.every((item, index) => item === other[index]);
const show = list => '[' + list.map(item => `'${item}'`).join(', ') + ']';

function walk(node, file) {
    if (Array.isArray(node)) {
        for (const value of node) walk(value, file);
    } else if (isObject(node)) {
        const onlyKeyAndValues = Object.keys(node).every(name => name === 'key' || name === 'values');
        if (typeof node.key === 'string' && onlyKeyAndValues) {
            const values = Object.keys(node.values || {}).sort();
            if (!found.has(node.key)) found.set(node.key, new Set());
            found.get(node.key).add(file);
            const words = wordsOf(node.key);
            if (!sameList(words, values)) failures.push(`${file}: '${node.key}' has words ${show(words)} and values ${show(values)}`);
        }
        for (const value of Object.values(node)) walk(value, file);
    }
}

const files = readdirSync(answers)
    .filter(name => name.endsWith('.json') && !name.startsWith('openapi') && !name.startsWith('setup.translations'))
    .sort();
for (const name of files) walk(JSON.parse(readFileSync(join(answers, name), 'utf8')), name);

for (const key of [...found.keys()].sort()) {
    if (!(key in table)) {
        failures.push(`'${key}' is sent in ${[...found.get(key)].sort()[0]} and is not in the table`);
    } else if (!sameList(wordsOf(table[key]), wordsOf(key))) {
        failures.push(`'${key}' and its translation '${table[key]}' do not use the same words`);
    }
}

const unused = Object.keys(table).filter(key => !found.has(key));
console.log(`files: ${files.length}; keys sent: ${found.size}; keys in the table: ${Object.keys(table).length}; not sent by any answer: ${unused.length}; failures: ${failures.length}`);
for (const failure of failures) console.log('FAIL ' + failure);
process.exit(failures.length ? 1 : 0);
