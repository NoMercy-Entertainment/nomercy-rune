// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// The test id of a button is the id of its component, "@", and the id of the action:
//
//     /home/continue#NMCarousel/NMCard:tv/37136@play
//
// Nobody types it and it is not a field: every client makes it the same way. That only works when,
// inside one component, every button and every menu item has its own action id.
//
// Usage: node check-action-ids.mjs <answers folder>
// Prints the counts and every failure. Exit code 1 on a failure.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const answers = process.argv[2];
let components = 0;
let buttons = 0;
const failures = [];
const seenEverywhere = new Map(); // test id -> the files it is in

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function walk(node, file) {
    if (Array.isArray(node)) {
        for (const value of node) walk(value, file);
    } else if (isObject(node)) {
        const props = 'component' in node ? node.props : null;
        if (isObject(props)) {
            const actions = [...(props.actions || []), ...(props.menu || [])];
            if (actions.length) components += 1;
            const ids = new Set();
            for (const action of actions) {
                buttons += 1;
                const actionId = action.id;
                if (!actionId) {
                    failures.push(`${file}: a button of ${props.id} has no action id`);
                } else if (ids.has(actionId)) {
                    failures.push(`${file}: ${props.id} has the action id '${actionId}' twice`);
                } else {
                    ids.add(actionId);
                    const testId = `${props.id}@${actionId}`;
                    if (!seenEverywhere.has(testId)) seenEverywhere.set(testId, new Set());
                    if (seenEverywhere.get(testId).has(file)) failures.push(`${file}: the test id ${testId} is there twice`);
                    seenEverywhere.get(testId).add(file);
                }
            }
        }
        for (const value of Object.values(node)) walk(value, file);
    }
}

const files = readdirSync(answers)
    .filter(name => name.endsWith('.json') && !name.startsWith('openapi') && !name.startsWith('setup.translations'))
    .sort();
for (const name of files) walk(JSON.parse(readFileSync(join(answers, name), 'utf8')), name);

console.log(`files: ${files.length}; components with buttons: ${components}; buttons: ${buttons}; test ids: ${seenEverywhere.size}; failures: ${failures.length}`);
for (const failure of failures) console.log('FAIL ' + failure);
process.exit(failures.length ? 1 : 0);
