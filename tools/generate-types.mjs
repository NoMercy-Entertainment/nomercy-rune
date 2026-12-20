// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Makes the TypeScript types of one component set from its contract file.
//
// Usage: node generate-types.mjs <contract.json> <out.ts>
//
// One interface for every component and every shape of the set, a union SetComponent
// and a map ComponentProps from the wire name to the props type. The shapes and the four
// abilities that every set shares come from the package @nomercy-entertainment/rune.
// A field with "accepts" gets the union of those components instead of the open SetComponent.

import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const PACKAGE = '@nomercy-entertainment/rune';
const SCALARS = {
    string: 'string', dateTime: 'string', integer: 'number', number: 'number',
    boolean: 'boolean', any: 'JsonValue', text: 'Text', component: 'SetComponent',
};
const FROM_PACKAGE = { any: 'JsonValue', text: 'Text' };

const sorted = names => [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const member = name => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name));

// The shapes the package holds are named in the contract file (engineShapes). A set does not get its own copy of these.
export function generateTypes(contract, contractName) {
    const { engineShapes } = contract;
    if (!Array.isArray(engineShapes)) {
        throw new Error(`${contractName} has no "engineShapes" list: make the contract file again with the current engine`);
    }
    const base = Object.keys(contract.base.props);
    const setShapes = sorted(Object.keys(contract.shapes).filter(name => !engineShapes.includes(name)));
    const components = sorted(Object.keys(contract.components));
    const imports = new Set(['BaseProps']);

    // One component of the set, as it is on the wire.
    const wireOf = name => `{ readonly component: ${JSON.stringify(name)}; readonly props: ${name}Props }`;

    // "accepts" (the components a field takes) replaces the open component type by the union of those components.
    function typeOf(kind, accepts) {
        if (kind === 'component' && accepts !== undefined) {
            return sorted(accepts).map(wireOf).join(' | ');
        }
        if (kind in SCALARS) {
            if (kind in FROM_PACKAGE) imports.add(FROM_PACKAGE[kind]);
            return SCALARS[kind];
        }
        const list = /^list<(.+)>$/.exec(kind)?.[1];
        if (list !== undefined) {
            const item = typeOf(list, accepts);
            return `readonly ${accepts === undefined ? item : `(${item})`}[]`;
        }
        const map = /^map<(.+)>$/.exec(kind)?.[1];
        if (map !== undefined) return `Readonly<Record<string, ${typeOf(map, accepts)}>>`;
        if (engineShapes.includes(kind)) imports.add(kind);
        return kind;
    }

    function fieldsOf(spec, skip) {
        return sorted(Object.keys(spec.fields))
            .filter(name => !skip.includes(name))
            .map(name => {
                const field = spec.fields[name];
                return `    readonly ${member(name)}${field.required ? '' : '?'}: ${typeOf(field.type, field.accepts)};`;
            });
    }

    const body = [];
    for (const name of setShapes) {
        const shape = contract.shapes[name];
        if (shape.values) {
            body.push(`export type ${name} = ${shape.values.map(value => JSON.stringify(value)).join(' | ')};`, '');
        } else {
            body.push(`export interface ${name} {`, ...fieldsOf(shape, []), '}', '');
        }
    }
    for (const name of components) {
        body.push(`export interface ${name}Props extends BaseProps {`, ...fieldsOf(contract.components[name], base), '}', '');
    }
    body.push('export interface ComponentProps {');
    for (const name of components) body.push(`    readonly ${member(name)}: ${name}Props;`);
    body.push('}', '', 'export type SetComponent =');
    for (const name of components) {
        body.push(`    | ${wireOf(name)}`);
    }
    body.push('');

    const head = [
        `// Made by tools/generate-types.mjs from ${contractName}. Do not edit.`,
        `import type { ${sorted(imports).join(', ')} } from '${PACKAGE}';`,
        '',
    ];
    return [...head, ...body].join('\n').replace(/\n+$/, '\n');
}

function main() {
    const [contractFile, outFile] = process.argv.slice(2);
    if (!contractFile || !outFile) {
        console.log('Usage: node generate-types.mjs <contract.json> <out.ts>');
        process.exit(2);
    }
    const contract = JSON.parse(readFileSync(contractFile, 'utf8'));
    let text;
    try {
        text = generateTypes(contract, basename(contractFile));
    } catch (error) {
        console.log(`FAIL ${error.message}`);
        process.exit(1);
    }
    writeFileSync(outFile, text);
    console.log(`wrote ${outFile}: components: ${Object.keys(contract.components).length}; shapes: ${Object.keys(contract.shapes).length}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
