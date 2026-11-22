// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Check the component ids in saved page answers.
//
// Usage: node check-component-ids.mjs <folder with answers> [<second run of the same answers>]
//
// Per answer file:
//   1. every component ({"component": ..., "props": {...}}) has an id
//   2. no id is used twice
//   3. every id starts with the address of the slot it is in
// With a second folder: every file is byte for byte the same (the ids do not change between runs).
// Exit code 1 when a check fails.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function components(node, slotLink, found) {
    if (Array.isArray(node)) {
        for (const value of node) components(value, slotLink, found);
    } else if (isObject(node)) {
        if (typeof node.link === 'string' && 'components' in node && 'key' in node) slotLink = node.link;
        if ('component' in node && isObject(node.props)) found.push([node.component, node.props.id, slotLink]);
        for (const value of Object.values(node)) components(value, slotLink, found);
    }
}

const folder = process.argv[2];
const second = process.argv[3];
let failures = 0;
let total = 0;
// The contract file describes components; it holds none (its envelope has fields named component and props).
const files = readdirSync(folder)
    .filter(name => name.endsWith('.json') && name !== 'openapi.json' && !name.startsWith('rune-contract'))
    .sort();

for (const name of files) {
    const found = [];
    components(JSON.parse(readFileSync(join(folder, name), 'utf8')), null, found);
    total += found.length;
    const seen = new Set();
    for (const [component, identity, slotLink] of found) {
        if (!identity) {
            console.log(`FAIL ${name}: ${component} has no id`);
            failures += 1;
        } else if (seen.has(identity)) {
            console.log(`FAIL ${name}: id used twice: ${identity}`);
            failures += 1;
        } else if (slotLink === null || !identity.startsWith(slotLink + '#')) {
            console.log(`FAIL ${name}: id ${identity} does not start with its slot address ${slotLink}`);
            failures += 1;
        }
        seen.add(identity || '');
    }
    if (second && !readFileSync(join(folder, name)).equals(readFileSync(join(second, name)))) {
        console.log(`FAIL ${name}: differs between the two runs`);
        failures += 1;
    }
}

console.log(`files: ${files.length}; components: ${total}; failures: ${failures}` + (second ? '; two runs compared' : ''));
process.exit(failures ? 1 : 0);
