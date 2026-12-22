// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { isRecord, type JsonRecord, type RuneJson } from './json.ts';

export interface FieldSpec {
  readonly type: string;
  readonly required?: boolean;
  // The wire names of the components this field takes as children. Absent: any component.
  readonly accepts?: readonly string[];
}

export interface ShapeSpec {
  readonly fields: Readonly<Record<string, FieldSpec>>;
  // An enum: the words the wire holds. It has no fields.
  readonly values?: readonly string[];
}

export interface Contract {
  readonly version: number;
  // The shapes the engine itself owns: a set's generated types import these.
  readonly engineShapes: readonly string[];
  // One component on the wire: { component, props }.
  readonly envelope: ShapeSpec;
  readonly base: {
    readonly props: Readonly<Record<string, string>>;
    readonly shapes: Readonly<Record<string, ShapeSpec>>;
    readonly fieldTypes: readonly string[];
  };
  readonly components: Readonly<Record<string, ShapeSpec>>;
  readonly shapes: Readonly<Record<string, ShapeSpec>>;
}

export class RuneContractError extends Error {
  readonly path: string;

  constructor(path: string, message: string) {
    super(`${path}: ${message}`);
    this.name = 'RuneContractError';
    this.path = path;
  }
}

// The engine reads these three answers, so every contract has to describe them.
const REQUIRED_SHAPES = ['PageAnswer', 'PageSlot', 'WriteAnswer'];
const BUILT_IN_KINDS = ['string', 'dateTime', 'integer', 'number', 'boolean', 'any', 'text', 'component'];

function readRecord(value: RuneJson | undefined, path: string): JsonRecord {
  if (!isRecord(value))
    throw new RuneContractError(path, 'is not an object');

  return value;
}

function readField(value: RuneJson | undefined, path: string) {
  const field = readRecord(value, path);
  const { type, required, accepts } = field;

  if (typeof type !== 'string')
    throw new RuneContractError(`${path}.type`, 'is not a string');

  if (required !== undefined && typeof required !== 'boolean') {
    throw new RuneContractError(`${path}.required`, 'is not a boolean');
  }

  return {
    type,
    ...(required === undefined
      ? {}
      : { required }),
    ...(accepts === undefined
      ? {}
      : { accepts: readNames(accepts, `${path}.accepts`) }),
  } as const satisfies FieldSpec;
}

function readShape(shape: RuneJson | undefined, path: string) {
  const record = readRecord(shape, path);

  if (record.values !== undefined)
    return { fields: {}, values: readNames(record.values, `${path}.values`) } as const satisfies ShapeSpec;

  const fields = readRecord(record.fields, `${path}.fields`);
  const specs = Object.entries(fields).map(([field, spec]) =>
    [field, readField(spec, `${path}.fields.${field}`)]);

  return { fields: Object.fromEntries(specs) } as const satisfies ShapeSpec;
}

function readShapes(value: RuneJson | undefined, path: string): Record<string, ShapeSpec> {
  const shapes = readRecord(value, path);

  return Object.fromEntries(Object.entries(shapes).map(([name, shape]) =>
    [name, readShape(shape, `${path}.${name}`)]));
}

function readNames(value: RuneJson | undefined, path: string): string[] {
  if (!Array.isArray(value))
    throw new RuneContractError(path, 'is not a list');

  return value.map((name, index) => {
    if (typeof name !== 'string')
      throw new RuneContractError(`${path}[${index}]`, 'is not a string');

    return name;
  });
}

function checkKind(kind: string, shapes: Readonly<Record<string, ShapeSpec>>, path: string): void {
  const inner = /^(?:list|map)<(.+)>$/.exec(kind);

  if (inner?.[1] !== undefined) {
    checkKind(inner[1], shapes, path);

    return;
  }

  if (BUILT_IN_KINDS.includes(kind) || kind in shapes) return;

  throw new RuneContractError(path, `names a type '${kind}' that the contract does not describe`);
}

function checkShapes(
  group: Readonly<Record<string, ShapeSpec>>,
  shapes: Readonly<Record<string, ShapeSpec>>,
  path: string,
): void {
  for (const [name, shape] of Object.entries(group)) {
    for (const [field, spec] of Object.entries(shape.fields)) {
      checkKind(spec.type, shapes, `${path}.${name}.fields.${field}.type`);
    }
  }
}

// Checks the form of the contract file, so the reader can trust it. Throws a RuneContractError with the path.
export function readContract(json: RuneJson): Contract {
  const root = readRecord(json, '$');
  const { version } = root;

  if (typeof version !== 'number')
    throw new RuneContractError('$.version', 'is not a number');

  const base = readRecord(root.base, '$.base');
  const props = Object.entries(readRecord(base.props, '$.base.props')).map(([name, kind]) => {
    if (typeof kind !== 'string')
      throw new RuneContractError(`$.base.props.${name}`, 'is not a string');

    return [name, kind] as const;
  });
  const contract = {
    version,
    engineShapes: readNames(root.engineShapes, '$.engineShapes'),
    envelope: readShape(root.envelope, '$.envelope'),
    base: {
      props: Object.fromEntries(props),
      shapes: readShapes(base.shapes, '$.base.shapes'),
      fieldTypes: readNames(base.fieldTypes, '$.base.fieldTypes'),
    },
    components: readShapes(root.components, '$.components'),
    shapes: readShapes(root.shapes, '$.shapes'),
  } as const satisfies Contract;

  for (const name of REQUIRED_SHAPES) {
    if (!(name in contract.shapes))
      throw new RuneContractError(`$.shapes.${name}`, 'is missing');
  }

  checkShapes(contract.shapes, contract.shapes, '$.shapes');
  checkShapes(contract.components, contract.shapes, '$.components');
  checkShapes(contract.base.shapes, contract.shapes, '$.base.shapes');

  for (const [name, kind] of props) {
    checkKind(kind, contract.shapes, `$.base.props.${name}`);
  }

  return contract;
}
