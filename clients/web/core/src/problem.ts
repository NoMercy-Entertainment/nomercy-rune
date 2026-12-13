// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { isList, isRecord, type RuneJson } from './json.ts';
import type { ProblemError, Text } from './wire.ts';

// A failed request is problem details, RFC 9457 (it replaces RFC 7807). This is the one reader of it.
// A reader never throws: a body that is no problem details gives a problem made from the status alone.

export interface ProblemDetails {
  // The HTTP status (3.1.2).
  readonly status: number;
  // 3.1.3. Without one: "the server answered <status>".
  readonly title: string;
  // 3.1.1. "about:blank" when the server sent none.
  readonly type: string;
  readonly detail?: string;
  readonly instance?: string;
  // An extension of the host server (3.2): the id support needs.
  readonly traceId?: string;
  // The field errors, from the list form or from the object form (3.2 and the host framework).
  readonly errors: readonly ProblemError[];
}

const nonEmpty = (value: RuneJson | undefined): string | undefined =>
  typeof value === 'string' && value !== ''
    ? value
    : undefined;

// RFC 6901 6 and 3: "#/name", with "~" as "~0" and "/" as "~1", percent-encoded as a URI fragment.
const pointerOf = (field: string): string =>
  `#/${encodeURIComponent(field.replaceAll('~', '~0').replaceAll('/', '~1'))}`;

// 3 (the example): [{ detail, pointer }]. An item with no detail text is left out (3.1: a wrong type is ignored).
const fromList = (list: readonly RuneJson[]): ProblemError[] =>
  list.flatMap((item) => {
    if (!isRecord(item) || typeof item.detail !== 'string')
      return [];

    return [{
      detail: item.detail,
      pointer: typeof item.pointer === 'string'
        ? item.pointer
        : '',
    }];
  });

// The host framework's form: { "name": ["text", ...] }. The same errors, with the pointer of the field.
const fromObject = (object: Readonly<Record<string, RuneJson>>): ProblemError[] =>
  Object.entries(object).flatMap(([field, texts]) =>
    (isList(texts)
      ? texts
      : [texts]).flatMap((text) =>
      typeof text === 'string'
        ? [{ detail: text, pointer: pointerOf(field) }]
        : []));

function errorsOf(value: RuneJson | undefined) {
  if (isList(value))
    return fromList(value);

  return isRecord(value)
    ? fromObject(value)
    : [] as const satisfies readonly ProblemError[];
}

export function readProblem(json: RuneJson, status: number) {
  const body = isRecord(json)
    ? json
    : {};
  const detail = nonEmpty(body.detail);
  const instance = nonEmpty(body.instance);
  const traceId = nonEmpty(body.traceId);

  return {
    status,
    title: nonEmpty(body.title) ?? `the server answered ${status}`,
    type: nonEmpty(body.type) ?? 'about:blank',
    ...(detail === undefined
      ? {}
      : { detail }),
    ...(instance === undefined
      ? {}
      : { instance }),
    ...(traceId === undefined
      ? {}
      : { traceId }),
    errors: errorsOf(body.errors),
  } as const satisfies ProblemDetails;
}

// The text for each wrong field, by the name of the field: what a form shows under the field.
// A pointer into the body of one segment ("#/name") names a field. A deeper pointer names no field of a form.
export function fieldErrors(problem: ProblemDetails | undefined): Readonly<Record<string, Text>> {
  const byField: Record<string, Text> = {};

  for (const { detail, pointer } of problem?.errors ?? []) {
    if (!pointer.startsWith('#/')) continue;

    const segments = pointer.slice(2).split('/');
    const [segment] = segments;

    if (segments.length !== 1 || segment === undefined || segment === '') continue;

    const name = decodeURIComponent(segment).replaceAll('~1', '/').replaceAll('~0', '~');

    byField[name] ??= detail;
  }

  return byField;
}
