// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// JavaScript reads 7 and 7.0 as the same number. The contract does not: 7.0 is not an integer.
// So a number that is written with a point or an exponent is kept apart, as a Fraction.
export class Fraction {
  readonly value: number;

  constructor(value: number) {
    this.value = value;
  }
}

export type JsonValue =
  | string |
  number |
  boolean |
  null |
  readonly JsonValue[] |
  { readonly [key: string]: JsonValue };

// What parseRune gives: JSON where a fraction is a Fraction.
export type RuneJson =
  | JsonValue |
  Fraction |
  readonly RuneJson[] |
  { readonly [key: string]: RuneJson };

export type JsonRecord = Readonly<Record<string, RuneJson>>;

export function isList(value: unknown): value is readonly RuneJson[] {
  return Array.isArray(value);
}

export function isRecord(value: unknown): value is JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    !(value instanceof Fraction);
}

export function hasOnly(value: JsonRecord, names: readonly string[]): boolean {
  return Object.keys(value).every((name) => names.includes(name));
}

const isFractionSource = (source: string): boolean => /[.eE]/.test(source);

// Needs Node 22 or a browser that gives the reviver the source text of a number.
export function parseRune(text: string): RuneJson {
  return JSON.parse(text, (_key, value: RuneJson, context?: { source?: string }) =>
    typeof value === 'number' && isFractionSource(context?.source ?? '')
      ? new Fraction(value)
      : value);
}

// The value without the Fraction wrappers, as plain JSON data.
export function plain(value: RuneJson): JsonValue {
  if (value instanceof Fraction)
    return value.value;

  if (isList(value))
    return value.map(plain);

  if (isRecord(value))
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, plain(item)]));

  return value;
}
