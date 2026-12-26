// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { Contract, ShapeSpec } from './contract.ts';
import {
  Fraction,
  hasOnly,
  isList,
  isRecord,
  plain,
  type JsonRecord,
  type JsonValue,
  type RuneJson,
} from './json.ts';
import type {
  Change,
  ComponentData,
  PageAnswer,
  PageSlot,
  Removed,
  Text,
  Translations,
  UpdateRule,
  WriteAnswer,
} from './wire.ts';

// badChild: a component in a place whose parent does not take it (the field's "accepts"). It is kept, and reported.
export type ProblemKind = 'unknownComponent' | 'unknownField' | 'badField' | 'badChild';

// A thing wrong in an answer that was read (not the problem details of a failed request: see problem.ts).
export interface ReadProblem {
  readonly kind: ProblemKind;
  readonly path: string;
  readonly message: string;
}

export interface ReadResult<T> {
  readonly value: T;
  readonly problems: readonly ReadProblem[];
}

export interface UnknownReadComponent extends ComponentData {
  readonly known: false;
}

export interface KnownReadComponent extends ComponentData {
  readonly known: true;
  readonly usable: boolean;
}

export type ReadComponent = UnknownReadComponent | KnownReadComponent;

export interface ReadSlot extends Omit<PageSlot, 'components'> {
  readonly components: readonly ReadComponent[];
}

export interface ReadPage extends Omit<PageAnswer, 'slots'> {
  readonly slots: readonly ReadSlot[];
}

// Thrown when the top level is not an answer of the kind asked for. Answer content never throws.
export class RuneReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RuneReadError';
  }
}

interface Walk {
  readonly contract: Contract;
  readonly problems: ReadProblem[];
}

interface Part {
  readonly value: JsonValue;
  readonly ok: boolean;
}

const typeName = (value: RuneJson): string => {
  if (value === null)
    return 'null';

  if (Array.isArray(value))
    return 'a list';

  if (value instanceof Fraction)
    return 'a number';

  return `a ${typeof value}`;
};

function report(walk: Walk, kind: ProblemKind, path: string, message: string): void {
  walk.problems.push({
    kind,
    path,
    message,
  });
}

function bad(walk: Walk, path: string, message: string, value: RuneJson): Part {
  report(walk, 'badField', path, message);

  return { value: plain(value), ok: false };
}

// drop: inside component props a list entry that does not fit is left out. The answer's own lists keep every entry.
function readFields(value: RuneJson, spec: ShapeSpec, path: string, walk: Walk, drop = false) {
  if (!isRecord(value))
    return bad(walk, path, `is ${typeName(value)}, not an object`, value);

  let ok = true;
  const entries: [string, JsonValue][] = [];

  for (const [name, item] of Object.entries(value)) {
    const field = spec.fields[name];

    if (field === undefined) {
      report(walk, 'unknownField', `${path}.${name}`, 'is not in the contract');
      entries.push([name, plain(item)]);
      continue;
    }

    // A null on an optional field is the same as no field.
    if (item === null && field.required !== true) continue;

    const part = readKind(item, field.type, `${path}.${name}`, walk, field.accepts, drop);

    ok &&= part.ok;
    entries.push([name, part.value]);
  }

  for (const [name, field] of Object.entries(spec.fields)) {
    if (field.required !== true || name in value) continue;

    report(walk, 'badField', `${path}.${name}`, 'is required and missing');
    ok = false;
  }

  return { value: Object.fromEntries(entries), ok } as const satisfies Part;
}

function readComponent(
  value: RuneJson,
  path: string,
  walk: Walk,
  accepts?: readonly string[],
): Part {
  const unreadable = (message: string): Part => {
    report(walk, 'badField', path, message);

    return { value: {
      component: '',
      props: {},
      known: false,
    }, ok: false };
  };

  if (!isRecord(value))
    return unreadable(`is ${typeName(value)}, not { component, props }`);

  const { component, props } = value;

  if (typeof component !== 'string' || !isRecord(props)) {
    return unreadable('is not { component, props }');
  }

  for (const name of Object.keys(value)) {
    if (name !== 'component' && name !== 'props') {
      report(walk, 'unknownField', `${path}.${name}`, 'is not part of a component');
    }
  }

  if (accepts !== undefined && !accepts.includes(component)) {
    const takes = accepts.join(', ');

    report(walk, 'badChild', path, `component '${component}' is not a child its parent takes (${takes})`);
  }

  const spec = walk.contract.components[component];

  if (spec === undefined) {
    report(walk, 'unknownComponent', path, `component '${component}' is not in the contract`);

    return { value: {
      component,
      props: plain(props),
      known: false,
    }, ok: true };
  }

  const read = readFields(props, spec, `${path}.props`, walk, true);

  return { value: {
    component,
    props: read.value,
    known: true,
    usable: read.ok,
  }, ok: true };
}

const isTextValue = (value: unknown): value is Text => typeof value === 'string' ||
  (isRecord(value) && typeof value.key === 'string' && hasOnly(value, ['key', 'values']));

// The kinds that are one value. Each has a check and the words for a problem.
const SCALARS = new Map<string, readonly [(value: RuneJson) => boolean, string]>([
  ['string', [(value) => typeof value === 'string', 'a string']],
  ['dateTime', [(value) => typeof value === 'string', 'a dateTime']],
  ['integer', [(value) => typeof value === 'number' && Number.isInteger(value), 'an integer']],
  ['number', [(value) => typeof value === 'number' || value instanceof Fraction, 'a number']],
  ['boolean', [(value) => typeof value === 'boolean', 'a boolean']],
  ['text', [isTextValue, 'a text (a string, or { key, values })']],
]);

function readKind(
  value: RuneJson,
  kind: string,
  path: string,
  walk: Walk,
  accepts?: readonly string[],
  drop = false,
): Part {
  if (kind === 'any')
    return { value: plain(value), ok: true };

  const scalar = SCALARS.get(kind);

  if (scalar !== undefined) {
    return scalar[0](value)
      ? { value: plain(value), ok: true }
      : bad(walk, path, `is not ${scalar[1]}`, value);
  }

  if (kind === 'component')
    return readComponent(value, path, walk, accepts);

  const list = /^list<(.+)>$/.exec(kind)?.[1];

  if (list !== undefined)
    return readList(value, list, path, walk, accepts, drop);

  const map = /^map<(.+)>$/.exec(kind)?.[1];

  if (map !== undefined)
    return readMap(value, map, path, walk, accepts, drop);

  return readShape(value, kind, path, walk, drop);
}

function readList(
  value: RuneJson,
  item: string,
  path: string,
  walk: Walk,
  accepts: readonly string[] | undefined,
  drop: boolean,
): Part {
  if (!isList(value))
    return bad(walk, path, 'is not a list', value);

  const parts = value.map((entry, index) => readKind(entry, item, `${path}[${index}]`, walk, accepts, drop));
  const shape = walk.contract.shapes[item];

  // A newer server may send a list entry this client cannot read: drop it, keep the rest.
  if (drop && shape !== undefined && shape.values === undefined)
    return { value: parts.filter((part) => part.ok).map((part) => part.value), ok: true };

  return { value: parts.map((part) => part.value), ok: parts.every((part) => part.ok) };
}

function readMap(
  value: RuneJson,
  item: string,
  path: string,
  walk: Walk,
  accepts: readonly string[] | undefined,
  drop: boolean,
) {
  if (!isRecord(value))
    return bad(walk, path, 'is not a map', value);

  const parts = Object.entries(value).map(([name, entry]) =>
    [name, readKind(entry, item, `${path}.${name}`, walk, accepts, drop)] as const);

  return {
    value: Object.fromEntries(parts.map(([name, part]) => [name, part.value])),
    ok: parts.every(([, part]) => part.ok),
  } as const satisfies Part;
}

function readShape(value: RuneJson, kind: string, path: string, walk: Walk, drop: boolean): Part {
  const shape = walk.contract.shapes[kind];

  if (shape === undefined)
    return bad(walk, path, `the contract names a type '${kind}' it does not describe`, value);

  if (shape.values !== undefined) {
    return typeof value === 'string' && shape.values.includes(value)
      ? { value, ok: true }
      : { ...bad(walk, path, `is not one of ${shape.values.join(', ')}`, value), ok: true };
  }

  return readFields(value, shape, path, walk, drop);
}

const isStringList = (value: unknown): value is readonly string[] =>
  isList(value) && value.every((item) => typeof item === 'string');

// The items that pass the guard. Items that fail it already have a problem in the list.
function keep<T>(items: RuneJson | undefined, guard: (value: unknown) => value is T): T[] {
  const kept: T[] = [];

  for (const item of isList(items)
    ? items
    : []) {
    if (guard(item)) {
      kept.push(item);
    }
  }

  return kept;
}

const isString = (value: unknown): value is string => typeof value === 'string';

function isReadComponent(value: unknown): value is ReadComponent {
  if (!isRecord(value))
    return false;

  const { component, props, known, usable } = value;
  const shaped = typeof component === 'string' && isRecord(props) && typeof known === 'boolean';

  return shaped && (known
    ? typeof usable === 'boolean'
    : true);
}

const NOTHING: JsonRecord = {};

const isRemoved = (value: unknown): value is Removed =>
  isRecord(value) && typeof value.shows === 'string' &&
  (value.data === undefined || typeof value.data === 'string');

function isChange(value: unknown): value is Change {
  if (!isRecord(value))
    return false;

  const { changed, updated, removed } = value;

  return (changed === undefined || isStringList(changed)) &&
    (updated === undefined || isStringList(updated)) &&
    (removed === undefined || (isList(removed) && removed.every(isRemoved)));
}

function isUpdateRule(value: unknown): value is UpdateRule {
  return isRecord(value) && typeof value.when === 'string';
}

function isTranslations(value: unknown): value is Translations {
  return isRecord(value) && typeof value.language === 'string' &&
    isRecord(value.texts) && Object.values(value.texts).every(isString);
}

function slotOf(props: JsonRecord) {
  const { link, plugin, body, update, components } = props;

  return {
    key: keep(props.key, isString),
    link: typeof link === 'string'
      ? link
      : '',
    components: keep(components, isReadComponent),
    ...(typeof plugin === 'string'
      ? { plugin }
      : {}),
    ...(body === undefined
      ? {}
      : { body: plain(body) }),
    ...(isList(update)
      ? { update: keep(update, isUpdateRule) }
      : {}),
  } as const satisfies ReadSlot;
}

function walkOf(contract: Contract): Walk {
  return { contract, problems: [] };
}

function shapeOf(contract: Contract, name: string): ShapeSpec {
  const shape = contract.shapes[name];

  if (shape === undefined)
    throw new RuneReadError(`the contract has no shape '${name}'`);

  return shape;
}

export function readSlot(json: RuneJson, contract: Contract) {
  if (!isRecord(json) || !isList(json.components)) {
    throw new RuneReadError('$ is not a slot answer (an object with components)');
  }

  const walk = walkOf(contract);
  const read = readFields(json, shapeOf(contract, 'PageSlot'), '$', walk);

  return {
    value: slotOf(isRecord(read.value)
      ? read.value
      : NOTHING),
    problems: walk.problems,
  } as const satisfies ReadResult<ReadSlot>;
}

export function readPage(json: RuneJson, contract: Contract) {
  if (!isRecord(json) || !isList(json.slots)) {
    throw new RuneReadError('$ is not a page answer (an object with slots)');
  }

  const walk = walkOf(contract);
  const read = readFields(json, shapeOf(contract, 'PageAnswer'), '$', walk);
  const props = isRecord(read.value)
    ? read.value
    : NOTHING;
  const { title, slots, words } = props;

  return {
    value: {
      key: keep(props.key, isString),
      slots: keep(slots, isRecord).map(slotOf),
      ...(isTextValue(title)
        ? { title }
        : {}),
      ...(isTranslations(words)
        ? { words }
        : {}),
    },
    problems: walk.problems,
  } as const satisfies ReadResult<ReadPage>;
}

export function readWriteAnswer(json: RuneJson, contract: Contract) {
  if (!isRecord(json) || !('status' in json)) {
    throw new RuneReadError('$ is not a write answer (an object with status)');
  }

  const walk = walkOf(contract);
  const read = readFields(json, shapeOf(contract, 'WriteAnswer'), '$', walk);
  const { status, message, change, words } = isRecord(read.value)
    ? read.value
    : NOTHING;

  return {
    value: {
      status: typeof status === 'string'
        ? status
        : '',
      ...(isTextValue(message)
        ? { message }
        : {}),
      ...(isChange(change)
        ? { change }
        : {}),
      ...(isTranslations(words)
        ? { words }
        : {}),
    },
    problems: walk.problems,
  } as const satisfies ReadResult<WriteAnswer>;
}
