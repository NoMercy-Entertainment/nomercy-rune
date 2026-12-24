// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { isList, isRecord, type JsonValue } from './json.ts';
import type { ReadSlot } from './read.ts';

export type Props = Readonly<Record<string, JsonValue>>;

// A type and not an interface: an interface has no index signature, so it is not a JsonValue.
type Envelope = {
  readonly component: string;
  readonly props: Props;
};

type Entry = readonly [string, JsonValue | undefined];

const present = (entries: readonly Entry[]): Record<string, JsonValue> =>
  Object.fromEntries(entries.flatMap(([name, item]) =>
    item === undefined
      ? []
      : [[name, item] as const]));

// Decides for one component: undefined takes it out, props replace it, null leaves it and looks inside.
export type Visit = (props: Props) => Props | undefined | null;

function isComponentData(value: JsonValue): value is Envelope {
  return isRecord(value) && typeof value.component === 'string' && isRecord(value.props);
}

const rewriteEntries = (record: Props, visit: Visit): Entry[] =>
  Object.entries(record).map(([name, item]) => [name, rewriteValue(item, visit)] as const);

// An envelope or a list that lost something and has nothing left is gone too: it is undefined.
// Whatever did not change is returned as the same object, so a caller can compare by reference.
function rewriteValue(value: JsonValue, visit: Visit): JsonValue | undefined {
  if (isComponentData(value)) {
    const props = rewriteProps(value.props, visit);

    if (props === undefined)
      return undefined;

    return props === value.props
      ? value
      : { ...value, props };
  }

  if (isList(value)) {
    const items = value.map((item) => rewriteValue(item, visit));

    if (items.every((item, index) => item === value[index]))
      return value;

    const kept = items.filter((item) => item !== undefined);

    return kept.length === 0
      ? undefined
      : kept;
  }

  if (isRecord(value)) {
    const entries = rewriteEntries(value, visit);

    if (entries.every(([name, item]) => item === value[name]))
      return value;

    return present(entries);
  }

  return value;
}

export function rewriteProps(props: Props, visit: Visit): Props | undefined {
  const decided = visit(props);

  if (decided !== null)
    return decided;

  const entries = rewriteEntries(props, visit);

  if (entries.every(([name, item]) => item === props[name]))
    return props;

  // A component that lost a child it needs is gone, not left half empty.
  if (entries.some(([, item]) => item === undefined))
    return undefined;

  return present(entries);
}

export function rewriteSlot(slot: ReadSlot, visit: Visit) {
  const components = slot.components.flatMap((component) => {
    const props = rewriteProps(component.props, visit);

    if (props === undefined)
      return [];

    return [
      props === component.props
        ? component
        : { ...component, props },
    ];
  });

  const same = components.length === slot.components.length &&
    components.every((item, index) => item === slot.components[index]);

  return same
    ? slot
    : { ...slot, components } as const satisfies ReadSlot;
}

function propsInValue(value: JsonValue, test: (props: Props) => boolean): Props[] {
  if (isComponentData(value))
    return propsThatPass(value.props, test);

  if (isList(value))
    return value.flatMap((item) => propsInValue(item, test));

  return isRecord(value)
    ? Object.values(value).flatMap((item) => propsInValue(item, test))
    : [];
}

function propsThatPass(props: Props, test: (props: Props) => boolean): Props[] {
  return test(props)
    ? [props]
    : Object.values(props).flatMap((item) => propsInValue(item, test));
}

// The components of a slot, at any depth, whose props pass the test. It does not look inside one that passed.
export function propsIn(slot: ReadSlot, test: (props: Props) => boolean): Props[] {
  return slot.components.flatMap((component) => propsThatPass(component.props, test));
}
