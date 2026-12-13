// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Every ability of the engine has a row in abilities.tsv and a saved answer that shows it on the wire.
//
// Usage: node check-abilities.mjs [answers folder] [abilities.tsv]
//
// 1. every row: its answer file exists and holds the wire path (a11y.label) somewhere in it,
//    with the value after "=" when there is one (field.type=date)
// 2. every trigger, every field type, and every member of Accessibility, FocusRule and FieldRule that the contract
//    file names in its "base" entry, has a row
// 3. no id twice
// 4. a component that has "on" or focus.focusable true has a11y.label: a screen reader must be able to name it
// 5. a row with a client test ('web-core:<test file>#<ability id>' or 'web-vue:<test file>#<ability id>') names a
//    test file in clients/web/core/test or clients/web/vue/test that exists and has a test whose name holds the ability id;
//    a row with '-' in client-test fails: every ability has a client test
// 6. a row with a kotlin test ('kotlin-core:<test file>#<ability id>') names a file in clients/kotlin/core/src/jvmTest
//    that has a test whose name holds the ability id with "_" for "." (a Kotlin test name cannot hold a dot);
//    '-' is allowed until the Compose step, and every row that the web core proves has one
// Prints the counts and every failure. Exit code 1 on a failure.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const answers = process.argv[2] ?? join(ROOT, 'reference', 'answers');
const listFile = process.argv[3] ?? join(ROOT, 'abilities.tsv');
const failures = [];

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));

// Is the path in this value, at any depth? A list is searched item by item.
// "update.changed" is special: an update rule is { when: "changed" }, so the last part is a value.
// "field.type=date" is a path with a value: the path must be there with exactly that value.
function holds(node, parts, expected) {
    if (Array.isArray(node)) return node.some(item => holds(item, parts, expected));
    if (!isObject(node)) return false;
    const [first, ...rest] = parts;
    if (first in node) {
        if (rest.length === 0 && (expected === undefined || node[first] === expected)) return true;
        if (first === 'update' && rest.length === 1) return (node.update ?? []).some(rule => rule.when === rest[0]);
        if (rest.length > 0 && holds(node[first], rest, expected)) return true;
    }
    return Object.values(node).some(value => holds(value, parts, expected));
}

// The wire of a row: a path, and after "=" the value that path must have.
function splitWire(wire) {
    const at = wire.indexOf('=');
    return at < 0 ? [wire.split('.'), undefined] : [wire.slice(0, at).split('.'), wire.slice(at + 1)];
}

const rows = readFileSync(listFile, 'utf8')
    .split(/\r?\n/)
    .filter(line => line.length > 0)
    .slice(1)
    .map(line => {
        const [id, ability, wire, answer, clientTest, kotlinTest] = line.split('\t');
        return { id, ability, wire, answer, clientTest, kotlinTest };
    });

const cache = new Map();
const read = name => {
    if (!cache.has(name)) cache.set(name, existsSync(join(answers, name)) ? readJson(join(answers, name)) : null);
    return cache.get(name);
};

// 3. no id twice
const seen = new Set();
for (const row of rows) {
    if (seen.has(row.id)) failures.push(`the id '${row.id}' is in the list twice`);
    seen.add(row.id);
}

// 1. the row is shown by its answer
let withServerTest = 0;
for (const row of rows) {
    const answer = read(row.answer ?? '');
    if (answer === null) failures.push(`${row.id}: the answer file '${row.answer}' does not exist`);
    else if (!holds(answer, ...splitWire(row.wire))) failures.push(`${row.id}: '${row.wire}' is not in ${row.answer}`);
    else withServerTest += 1;
}

// 1b. every client test named in the list exists, and has the ability id in a test name
const CLIENT_TESTS = {
    'web-core': join(ROOT, 'clients', 'web', 'core', 'test'),
    'web-vue': join(ROOT, 'clients', 'web', 'vue', 'test'),
};
const testTitles = new Map();
const titlesOf = (client, file) => {
    const key = `${client}:${file}`;
    if (!testTitles.has(key)) {
        const path = join(CLIENT_TESTS[client], file);
        const text = existsSync(path) ? readFileSync(path, 'utf8') : null;
        testTitles.set(key, text === null ? null : [...text.matchAll(/\b(?:it|test)\s*\(\s*(['"`])(.*?)\1/g)].map(match => match[2]));
    }
    return testTitles.get(key);
};
let withClientTest = 0;
for (const row of rows) {
    if (row.clientTest === '-') {
        failures.push(`${row.id}: the row has no client test ('-' in client-test)`);
        continue;
    }
    const match = /^(web-core|web-vue):([^#]+)#(.+)$/.exec(row.clientTest ?? '');
    if (match === null) {
        failures.push(`${row.id}: the client test '${row.clientTest}' is not 'web-core:<test file>#<ability id>' or 'web-vue:<test file>#<ability id>'`);
        continue;
    }
    const [, client, file, id] = match;
    const titles = titlesOf(client, file);
    // The id is a whole word of the title: 'change.changed' is not found in 'update.changed'.
    const named = new RegExp(`(?<![\\w.])${id.replaceAll('.', '\\.')}(?![\\w.])`);
    if (id !== row.id) failures.push(`${row.id}: the client test names '${id}', not the ability`);
    else if (titles === null) failures.push(`${row.id}: the test file '${file}' does not exist in ${client === 'web-vue' ? 'clients/web/vue/test' : 'clients/web/core/test'}`);
    else if (!titles.some(title => named.test(title))) failures.push(`${row.id}: no test in ${file} has '${id}' in its name`);
    else withClientTest += 1;
}

// 6. the Kotlin tests: the same ability ids, with "_" for "." in the test name
const KOTLIN_TESTS = {
    'kotlin-core': join(ROOT, 'clients', 'kotlin', 'core', 'src', 'jvmTest', 'kotlin', 'tv', 'nomercy', 'rune'),
    'kotlin-compose': join(ROOT, 'clients', 'kotlin', 'compose', 'src', 'jvmTest', 'kotlin', 'tv', 'nomercy', 'rune', 'compose'),
};
const kotlinTitles = new Map();
const kotlinTitlesOf = (module, file) => {
    const path = join(KOTLIN_TESTS[module], file);
    if (!kotlinTitles.has(path)) {
        const text = existsSync(path) ? readFileSync(path, 'utf8') : null;
        kotlinTitles.set(path, text === null ? null : [...text.matchAll(/fun `(.*?)`/g)].map(match => match[1]));
    }
    return kotlinTitles.get(path);
};
let withKotlinTest = 0;
let withComposeTest = 0;
for (const row of rows) {
    if (row.kotlinTest === undefined) {
        failures.push(`${row.id}: the row has no kotlin-test column`);
        continue;
    }
    if (row.kotlinTest === '-') {
        failures.push(`${row.id}: the row has no kotlin test`);
        continue;
    }
    const match = /^(kotlin-core|kotlin-compose):([^#]+)#(.+)$/.exec(row.kotlinTest);
    if (match === null) {
        failures.push(`${row.id}: the kotlin test '${row.kotlinTest}' is not 'kotlin-core:<test file>#<ability id>' or 'kotlin-compose:...'`);
        continue;
    }
    const [, module, file, id] = match;
    const titles = kotlinTitlesOf(module, file);
    // A JVM test name cannot hold ":", so "trigger_press_ the tap" stands for "trigger.press: the tap".
    const named = new RegExp(`(?<![\\w.])${id.replaceAll('.', '_')}(?:_ |(?![\\w.]))`);
    if (id !== row.id) failures.push(`${row.id}: the kotlin test names '${id}', not the ability`);
    else if (titles === null) failures.push(`${row.id}: the test file '${file}' does not exist in the jvmTest folder of ${module}`);
    else if (!titles.some(title => named.test(title))) failures.push(`${row.id}: no test in ${file} has '${id.replaceAll('.', '_')}' in its name`);
    else if (module === 'kotlin-compose') withComposeTest += 1;
    else withKotlinTest += 1;
}

// 2. everything the contract names has a row
const wires = new Set(rows.map(row => row.wire));
const contractFile = join(answers, 'rune-contract.json');
if (!existsSync(contractFile)) {
    failures.push(`no contract file: ${contractFile}`);
} else {
    const base = readJson(contractFile).base;
    for (const [prop, shape] of Object.entries(base.props)) {
        if (prop === 'on') {
            if (!wires.has('on')) failures.push("'on' has no row in the list");
            continue;
        }
        for (const member of Object.keys(base.shapes[shape].fields)) {
            if (!wires.has(`${prop}.${member}`)) failures.push(`${prop}.${member} (${shape}) has no row in the list`);
        }
    }
    // "key:<name>" is covered by a row whose wire starts with "on.key:"
    for (const trigger of base.triggers) {
        const prefix = `on.${trigger.split('<')[0]}`;
        const covered = trigger.includes('<') ? [...wires].some(wire => wire.startsWith(prefix)) : wires.has(prefix);
        if (!covered) failures.push(`the trigger '${trigger}' has no row in the list`);
    }
    // every field type has a row with the wire "field.type=<type>"
    if (!Array.isArray(base.fieldTypes)) failures.push('the contract file has no base.fieldTypes');
    for (const type of base.fieldTypes ?? []) {
        if (!wires.has(`field.type=${type}`)) failures.push(`the field type '${type}' has no row in the list`);
    }
}

// 4. a component the user can act on has a name
function unnamed(node, file) {
    if (Array.isArray(node)) {
        for (const item of node) unnamed(item, file);
    } else if (isObject(node)) {
        const props = 'component' in node ? node.props : null;
        if (isObject(props) && (props.on !== undefined || props.focus?.focusable === true) && props.a11y?.label === undefined) {
            failures.push(`${file}: ${props.id} can be acted on and has no a11y.label`);
        }
        for (const value of Object.values(node)) unnamed(value, file);
    }
}

const files = readdirSync(answers).filter(name => name.endsWith('.json') && !name.startsWith('openapi') && !name.startsWith('rune-contract'));
for (const name of files.sort()) unnamed(readJson(join(answers, name)), name);

for (const failure of failures) console.log('FAIL ' + failure);
console.log(
    `abilities: ${rows.length}; with a server test: ${withServerTest}; with a client test: ${withClientTest}; without a client test: ${rows.filter(row => row.clientTest === '-').length}; with a kotlin test: ${withKotlinTest + withComposeTest} (core ${withKotlinTest}, compose ${withComposeTest}); without a kotlin test: ${rows.length - withKotlinTest - withComposeTest}; failures: ${failures.length}`);
process.exit(failures.length ? 1 : 0);
