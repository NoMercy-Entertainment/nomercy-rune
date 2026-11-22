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
}

export interface ShapeSpec {
  readonly fields: Readonly<Record<string, FieldSpec>>;
}

export interface Contract {
  readonly version: number;
  readonly base: {
    readonly props: Readonly<Record<string, string>>;
    readonly shapes: Readonly<Record<string, ShapeSpec>>;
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
  const { type, required } = field;

  if (typeof type !== 'string')
    throw new RuneContractError(`${path}.type`, 'is not a string');

  if (required === undefined)
    return { type } as const satisfies FieldSpec;

  if (typeof required !== 'boolean') {
    throw new RuneContractError(`${path}.required`, 'is not a boolean');
  }

  return { type, required } as const satisfies FieldSpec;
}

function readShapes(value: RuneJson | undefined, path: string): Record<string, ShapeSpec> {
  const shapes = readRecord(value, path);

  return Object.fromEntries(Object.entries(shapes).map(([name, shape]) => {
    const fields = readRecord(readRecord(shape, `${path}.${name}`).fields, `${path}.${name}.fields`);
    const specs = Object.entries(fields).map(([field, spec]) =>
      [field, readField(spec, `${path}.${name}.fields.${field}`)]);

    return [name, { fields: Object.fromEntries(specs) }];
  }));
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
    base: { props: Object.fromEntries(props), shapes: readShapes(base.shapes, '$.base.shapes') },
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
