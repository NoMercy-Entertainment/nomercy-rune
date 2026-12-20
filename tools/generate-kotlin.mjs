// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Makes the Kotlin types of the engine, and of one component set, from the same data the web types come from.
//
// Usage: node generate-kotlin.mjs --wire <out.kt>
//        node generate-kotlin.mjs <contract.json> <out.kt>
//
// --wire: the shapes the engine owns. It reads wireShapes from clients/web/core/src/wire.ts, so a
//         field list exists once for the web runtime and the Kotlin runtime.
// A contract file: one data class for every component and every shape of the set, a sealed interface
//         SetComponent and a function from ComponentData to the typed class.
// Every data class has fromJson: it gives null when a required field is missing or of another type.

import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WIRE_SOURCE = join(ROOT, 'clients/web/core/src/wire.ts');

const KOTLIN_KEYWORDS = new Set([
    'as', 'break', 'class', 'continue', 'do', 'else', 'false', 'for', 'fun', 'if', 'in', 'interface', 'is', 'null',
    'object', 'package', 'return', 'super', 'this', 'throw', 'true', 'try', 'typealias', 'typeof', 'val', 'var',
    'when', 'while',
]);
const HELPERS = ['asString', 'asLong', 'asDouble', 'asBoolean', 'asList', 'asMap'];

const sorted = names => [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const ident = name => (KOTLIN_KEYWORDS.has(name) ? `\`${name}\`` : name);
const literal = text => JSON.stringify(text).replaceAll('$', '\\$');

const SCALARS = {
    string: ['String', 'asString'],
    dateTime: ['String', 'asString'],
    integer: ['Long', 'asLong'],
    number: ['Double', 'asDouble'],
    boolean: ['Boolean', 'asBoolean'],
};

function innerOf(kind, word) {
    const match = new RegExp(`^${word}<(.+)>$`).exec(kind);
    return match ? match[1] : undefined;
}

function kotlinType(kind) {
    if (kind in SCALARS) return SCALARS[kind][0];
    if (kind === 'any') return 'JsonElement';
    if (kind === 'text') return 'Text';
    if (kind === 'component') return 'ComponentData';
    const list = innerOf(kind, 'list');
    if (list !== undefined) return `List<${kotlinType(list)}>`;
    const map = innerOf(kind, 'map');
    if (map !== undefined) return `Map<String, ${kotlinType(map)}>`;
    return kind;
}

// The Kotlin expression that reads one value of the kind from `expr` (a JsonElement?). It is null when it does not fit.
function decode(kind, expr, depth = 1) {
    if (kind in SCALARS) return `${expr}.${SCALARS[kind][1]}()`;
    if (kind === 'any') return expr;
    if (kind === 'text') return `Text.fromJson(${expr})`;
    if (kind === 'component') return `ComponentData.fromJson(${expr})`;
    const list = innerOf(kind, 'list');
    if (list !== undefined) return `${expr}.asList { v${depth} -> ${decode(list, `v${depth}`, depth + 1)} }`;
    const map = innerOf(kind, 'map');
    if (map !== undefined) return `${expr}.asMap { v${depth} -> ${decode(map, `v${depth}`, depth + 1)} }`;
    return `${kind}.fromJson(${expr})`;
}

// One data class with its fromJson.
function dataClass(name, spec, extend = '') {
    const names = sorted(Object.keys(spec.fields));
    const lines = [`public data class ${name}(`];
    for (const field of names) {
        const { type, required } = spec.fields[field];
        lines.push(required
            ? `    val ${ident(field)}: ${kotlinType(type)},`
            : `    val ${ident(field)}: ${kotlinType(type)}? = null,`);
    }
    lines.push(`)${extend} {`, '    public companion object {', `        public fun fromJson(json: JsonElement?): ${name}? {`,
        '            val obj = json as? JsonObject ?: return null', '', `            return ${name}(`);
    for (const field of names) {
        const read = decode(spec.fields[field].type, `obj[${literal(field)}]`);
        lines.push(`                ${ident(field)} = ${read}${spec.fields[field].required ? ' ?: return null' : ''},`);
    }
    lines.push('            )', '        }', '    }', '}', '');
    return lines;
}

// The Kotlin name of one enum value: "tv" -> Tv, "picture_in_picture" -> PictureInPicture.
const entryName = value => value.split(/[^A-Za-z0-9]+/).filter(Boolean).map(word => word[0].toUpperCase() + word.slice(1)).join('');

// A shape of { values } is an enum on the wire: one string, one entry each.
function enumClass(name, spec) {
    if (!spec.values.every(value => typeof value === 'string' && /^[A-Za-z]/.test(entryName(value)))) {
        throw new Error(`${name} has values that are not words: give the enum a string converter`);
    }
    const lines = [`public enum class ${name}(public val wire: String) {`];
    for (const value of spec.values) lines.push(`    ${entryName(value)}(${literal(value)}),`);
    lines.push('    ;', '', '    public companion object {',
        `        public fun fromJson(json: JsonElement?): ${name}? =`,
        '            json.asString()?.let { text -> entries.firstOrNull { it.wire == text } }',
        '    }', '}', '');
    return lines;
}

const shapeClass = (name, spec) => (spec.values ? enumClass(name, spec) : dataClass(name, spec));

function fieldSpecOf(field) {
    const parts = [literal(field.type)];
    if (field.required !== undefined) parts.push(`required = ${field.required}`);
    if (field.accepts !== undefined) parts.push(`accepts = listOf(${field.accepts.map(literal).join(', ')})`);
    return `FieldSpec(${parts.join(', ')})`;
}

const TEXT_AND_COMPONENT = `public sealed interface Text {
    public data class Plain(val value: String) : Text

    public data class Keyed(val key: String, val values: JsonObject? = null) : Text

    public companion object {
        public fun fromJson(json: JsonElement?): Text? {
            json.asString()?.let { return Plain(it) }

            val obj = json as? JsonObject ?: return null

            return obj["key"].asString()?.let { Keyed(it, obj["values"] as? JsonObject) }
        }
    }
}

// One component on the wire: { component, props }.
public data class ComponentData(val component: String, val props: JsonObject) {
    public companion object {
        public fun fromJson(json: JsonElement?): ComponentData? {
            val obj = json as? JsonObject ?: return null

            return ComponentData(
                component = obj["component"].asString() ?: return null,
                props = obj["props"] as? JsonObject ?: return null,
            )
        }
    }
}
`;

export function generateWire(wireShapes, baseProps) {
    const body = [];
    body.push('public val wireShapes: Map<String, ShapeSpec> = mapOf(');
    for (const [name, shape] of Object.entries(wireShapes)) {
        body.push(`    ${literal(name)} to ShapeSpec(`, '        mapOf(');
        for (const field of sorted(Object.keys(shape.fields))) {
            body.push(`            ${literal(field)} to ${fieldSpecOf(shape.fields[field])},`);
        }
        body.push('        ),', '    ),');
    }
    body.push(')', '');
    body.push('// The four abilities that every component of every set has, and the type of each.');
    body.push('public val baseProps: Map<String, String> = mapOf(');
    for (const [name, kind] of Object.entries(baseProps)) body.push(`    ${literal(name)} to ${literal(kind)},`);
    body.push(')', '', TEXT_AND_COMPONENT);
    for (const name of sorted(Object.keys(wireShapes))) body.push(...dataClass(name, wireShapes[name]));
    const head = [
        '// Made by tools/generate-kotlin.mjs --wire from clients/web/core/src/wire.ts. Do not edit.',
        'package tv.nomercy.rune',
        '',
        'import kotlinx.serialization.json.JsonElement',
        'import kotlinx.serialization.json.JsonObject',
        '',
    ];
    return [...head, ...body].join('\n').replace(/\n+$/, '\n');
}

export function generateSet(contract, contractName) {
    const { engineShapes } = contract;
    if (!Array.isArray(engineShapes)) {
        throw new Error(`${contractName} has no "engineShapes" list: make the contract file again with the current engine`);
    }
    const setShapes = sorted(Object.keys(contract.shapes).filter(name => !engineShapes.includes(name)));
    const components = sorted(Object.keys(contract.components));
    const body = [];
    for (const name of setShapes) body.push(...shapeClass(name, contract.shapes[name]));
    for (const name of components) body.push(...dataClass(`${name}Props`, contract.components[name]));
    body.push('public sealed interface SetComponent {', '    public val component: String', '}', '');
    for (const name of components) {
        body.push(`public data class ${name}(val props: ${name}Props) : SetComponent {`,
            `    override val component: String get() = ${literal(name)}`, '}', '');
    }
    body.push('// The typed component for a component of the wire. Null: the set has no component of this name.',
        'public fun setComponentOf(data: ComponentData): SetComponent? = when (data.component) {');
    for (const name of components) body.push(`    ${literal(name)} -> ${name}Props.fromJson(data.props)?.let(::${name})`);
    body.push('    else -> null', '}', '');
    const text = body.join('\n');
    const used = ['JsonElement', 'JsonObject']
        .map(name => `import kotlinx.serialization.json.${name}`)
        .concat(sorted(new Set([...engineShapes, 'ComponentData', 'Text', ...HELPERS]))
            .filter(name => new RegExp(`\\b${name}\\b`).test(text))
            .map(name => `import tv.nomercy.rune.${name}`));
    const head = [
        `// Made by tools/generate-kotlin.mjs from ${contractName}. Do not edit.`,
        'package tv.nomercy.rune.generated',
        '',
        ...used,
        '',
    ];
    return [...head, text].join('\n').replace(/\n+$/, '\n');
}

async function main() {
    const args = process.argv.slice(2);
    if (args[0] === '--wire' && args.length === 2) {
        const { wireShapes, baseProps } = await import(pathToFileURL(WIRE_SOURCE).href);
        writeFileSync(args[1], generateWire(wireShapes, baseProps));
        console.log(`wrote ${args[1]}: shapes: ${Object.keys(wireShapes).length}`);
        return;
    }
    if (args.length !== 2 || args[0].startsWith('--')) {
        console.log('Usage: node generate-kotlin.mjs --wire <out.kt>');
        console.log('       node generate-kotlin.mjs <contract.json> <out.kt>');
        process.exit(2);
    }
    const [contractFile, outFile] = args;
    const contract = JSON.parse(readFileSync(contractFile, 'utf8'));
    try {
        writeFileSync(outFile, generateSet(contract, basename(contractFile)));
    } catch (error) {
        console.log(`FAIL ${error.message}`);
        process.exit(1);
    }
    console.log(`wrote ${outFile}: components: ${Object.keys(contract.components).length}; shapes: ${Object.keys(contract.shapes).length}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
