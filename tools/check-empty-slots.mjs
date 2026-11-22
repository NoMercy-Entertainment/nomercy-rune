// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Check that an empty slot can be filled by the server.
//
// Usage: node check-empty-slots.mjs <folder with answers>
//
// The rule: an empty page must hold slots that server updates and content updates fill when they come in.
// Per page answer and per slot answer:
//   1. a slot has a key and an address (so it can be asked for and replaced)
//   2. a slot has a "changed" rule with a data name (so the server can say: this data changed, load again)
// A "pageLoad" or "interval" rule alone does not count: the server cannot reach that slot.
// Exit code 1 when a check fails.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function slotsOf(answer) {
    if (isObject(answer) && Array.isArray(answer.slots)) return answer.slots;
    if (isObject(answer) && 'components' in answer && 'link' in answer) return [answer];
    return [];
}

const folder = process.argv[2];
let failures = 0;
let total = 0;
let empty = 0;

for (const name of readdirSync(folder).filter(file => file.endsWith('.json')).sort()) {
    if (name === 'openapi.json') continue;
    for (const slot of slotsOf(JSON.parse(readFileSync(join(folder, name), 'utf8')))) {
        total += 1;
        const link = slot.link;
        if (!slot.key || !link) {
            console.log(`FAIL ${name}: a slot without key or address`);
            failures += 1;
            continue;
        }
        const isEmpty = slot.components.length === 0;
        if (isEmpty) empty += 1;
        const names = (slot.update || []).filter(rule => rule.when === 'changed').map(rule => rule.data);
        if (!names.some(Boolean)) {
            const state = isEmpty ? 'empty' : 'filled';
            console.log(`FAIL ${name}: slot ${link} (${state}) has no "changed" rule: the server cannot fill or refresh it`);
            failures += 1;
        }
    }
}

console.log(`slots: ${total}; empty: ${empty}; failures: ${failures}`);
process.exit(failures ? 1 : 0);
