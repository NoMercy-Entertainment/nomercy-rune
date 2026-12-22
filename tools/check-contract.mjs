// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Every saved answer must fit the contract file that the C# library writes.
//
// Usage: node check-contract.mjs <answers folder> [contract file]
//
// The contract file is <answers folder>/rune-contract.json, or the second argument. For every other answer:
//   - a component name must be in the contract
//   - every field must be in the contract, with the right type
//   - every required field must be there
//   - a child must be one of the components its field "accepts" (a field without "accepts" takes any)
//   - every type word in the contract file is in the list of types (the "base" part and the envelope too)
// So the contract file says exactly what is on the wire. A client library made from it can read every answer.
// Prints the counts and every failure. Exit code 1 on a failure.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// JavaScript reads 7 and 7.0 as the same number. The contract does not: 7.0 is not an integer.
// So a number that is written with a point or an exponent is kept apart, as a Fraction.
class Fraction {
    constructor(value) {
        this.value = value;
    }
}

if (JSON.parse('1.0', (key, value, context) => context?.source) !== '1.0') {
    console.log('FAIL this check needs Node 22 or newer (it reads how a number is written in the file)');
    process.exit(1);
}

const readJson = file =>
    JSON.parse(readFileSync(file, 'utf8'), (key, value, context) =>
        typeof value === 'number' && /[.eE]/.test(context.source) ? new Fraction(value) : value);

const answers = process.argv[2];
const manifestFile = process.argv[3] ?? join(answers, 'rune-contract.json');
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
const { components, shapes } = manifest;
const failures = [];
const checked = { components: 0, fields: 0 };

function fail(where, what) {
    failures.push(`${where}: ${what}`);
}

// The base of every component (on, a11y, focus, field) is named once, in "base". Each component has it, of that type.
if (!manifest.base?.props) {
    fail('contract', 'has no "base" entry');
} else {
    for (const [name, component] of Object.entries(components)) {
        for (const [prop, kind] of Object.entries(manifest.base.props)) {
            const has = component.fields[prop]?.type;
            if (has !== kind) fail(`component ${name}`, `base prop '${prop}' is ${has ?? 'missing'}, the base says ${kind}`);
        }
    }
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Fraction);
const hasOnly = (value, names) => Object.keys(value).every(name => names.includes(name));

function typeName(value) {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'a list';
    if (value instanceof Fraction) return 'a number';
    return `a ${typeof value}`;
}

function checkFields(value, fields, where) {
    if (!isObject(value)) {
        fail(where, `is ${typeName(value)}, not an object`);
        return;
    }
    for (const name of Object.keys(value)) {
        if (!(name in fields)) fail(where, `field '${name}' is not in the contract`);
    }
    for (const [name, field] of Object.entries(fields)) {
        if (name in value) {
            checked.fields += 1;
            check(value[name], field.type, `${where}.${name}`, field.accepts);
        } else if (field.required) {
            fail(where, `required field '${name}' is missing`);
        }
    }
}

// "accepts" is the list of wire names a field takes as children. It goes down through list<...> and map<...>.
function check(value, kind, where, accepts) {
    if (kind === 'any') return;

    if (kind === 'string' || kind === 'dateTime') {
        if (typeof value !== 'string') fail(where, `is not a ${kind}`);
    } else if (kind === 'integer') {
        if (typeof value !== 'number' || !Number.isInteger(value)) fail(where, 'is not an integer');
    } else if (kind === 'number') {
        if (typeof value !== 'number' && !(value instanceof Fraction)) fail(where, 'is not a number');
    } else if (kind === 'boolean') {
        if (typeof value !== 'boolean') fail(where, 'is not a boolean');
    } else if (kind === 'text') {
        const plain = typeof value === 'string';
        const keyed = isObject(value) && typeof value.key === 'string' && hasOnly(value, ['key', 'values']);
        if (!plain && !keyed) fail(where, 'is not a text (a string, or { key, values })');
    } else if (kind === 'component') {
        const isEnvelope = isObject(value) && Object.keys(value).length === 2 && 'component' in value && 'props' in value;
        if (!isEnvelope) {
            fail(where, 'is not { component, props }');
        } else if (!(value.component in components)) {
            fail(where, `component '${value.component}' is not in the contract`);
        } else {
            checked.components += 1;
            if (accepts && !accepts.includes(value.component)) {
                fail(where, `component '${value.component}' is not one of the children the parent takes (${accepts.join(', ')})`);
            }
            checkFields(value.props, components[value.component].fields, `${where}<${value.component}>`);
        }
    } else if (kind.startsWith('list<')) {
        if (!Array.isArray(value)) fail(where, 'is not a list');
        else value.forEach((item, index) => check(item, kind.slice(5, -1), `${where}[${index}]`, accepts));
    } else if (kind.startsWith('map<')) {
        if (!isObject(value)) fail(where, 'is not a map');
        else for (const [name, item] of Object.entries(value)) check(item, kind.slice(4, -1), `${where}.${name}`, accepts);
    } else if (kind in shapes && shapes[kind].values) {
        if (!shapes[kind].values.includes(value)) fail(where, `is not one of ${shapes[kind].values.join(', ')}`);
    } else if (kind in shapes) {
        checkFields(value, shapes[kind].fields, where);
    } else {
        fail(where, `the contract names a type '${kind}' it does not describe`);
    }
}

// Every type word in the contract file is one of the list above, or a shape of the file: components, shapes,
// the shapes of "base", the props of "base" and the envelope. "accepts" names components of the file.
const KINDS = ['string', 'integer', 'number', 'boolean', 'dateTime', 'any', 'text', 'component'];

function knownKind(kind) {
    const inner = /^(?:list|map)<(.+)>$/.exec(kind)?.[1];
    if (inner !== undefined) return knownKind(inner);
    return KINDS.includes(kind) || kind in shapes;
}

function checkWords(group, where) {
    for (const [name, spec] of Object.entries(group ?? {})) {
        for (const [field, entry] of Object.entries(spec.fields ?? {})) {
            if (typeof entry.type !== 'string' || !knownKind(entry.type)) {
                fail(`${where}.${name}.fields.${field}`, `type word '${entry.type}' is not in the list of types`);
            }
            for (const accepted of entry.accepts ?? []) {
                if (!(accepted in components)) fail(`${where}.${name}.fields.${field}`, `accepts '${accepted}', which is not a component of the contract`);
            }
        }
    }
}

checkWords(components, 'components');
checkWords(shapes, 'shapes');
checkWords(manifest.base?.shapes, 'base.shapes');
checkWords({ envelope: manifest.envelope }, 'envelope');
for (const [prop, kind] of Object.entries(manifest.base?.props ?? {})) {
    if (!knownKind(kind)) fail(`base.props.${prop}`, `type word '${kind}' is not in the list of types`);
}

// An answer is one of 5 shapes. The field that only that shape has tells which one.
function shapeOf(answer) {
    if (!isObject(answer)) return null;
    if ('slots' in answer) return 'PageAnswer';
    if ('components' in answer) return 'PageSlot';
    if ('texts' in answer) return 'Translations';
    // A write that worked has status "ok". A failed request is problem details (RFC 9457): status is the HTTP number.
    if ('status' in answer) return typeof answer.status === 'string' ? 'WriteAnswer' : 'Problem';
    return null;
}

// host.*: what another server sends (a client must read it, the contract does not describe it).
const files = readdirSync(answers)
    .filter(name => name.endsWith('.json') && !name.startsWith('openapi') && !name.startsWith('rune-contract') && !name.startsWith('host.'))
    .sort();

for (const name of files) {
    const answer = readJson(join(answers, name));
    // A 204 (a slot with nothing to show) has no body: its file holds null.
    if (answer === null) continue;
    const shape = shapeOf(answer);
    if (shape === null) fail(name, 'is none of the 5 answer shapes');
    else check(answer, shape, name);
}

console.log(
    `files: ${files.length}; components in the contract: ${Object.keys(components).length}; shapes: ${Object.keys(shapes).length}; ` +
    `components checked: ${checked.components}; fields checked: ${checked.fields}; failures: ${failures.length}`);
for (const failure of failures.slice(0, 40)) console.log('FAIL ' + failure);
process.exit(failures.length ? 1 : 0);
