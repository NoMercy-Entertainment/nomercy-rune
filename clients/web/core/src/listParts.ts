// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { isList, type JsonValue } from './json.ts';
import type { ReadSlot } from './read.ts';
import type { Props } from './rewrite.ts';

const NEXT = 'next';

const isComponentList = (value: JsonValue | undefined): value is readonly JsonValue[] =>
  isList(value) && value.length > 0 && value.every((item) =>
    typeof item === 'object' && item !== null && !isList(item) && typeof item.component === 'string');

// The target's props with the next part added to each list of components. `next` is the new part's own.
export function appendProps(target: Props, incoming: Props): Props {
  const entries = Object.entries(target)
    .filter(([name]) => name !== NEXT)
    .map(([name, value]) => {
      const more = incoming[name];

      return [
        name,
        isComponentList(value) && isComponentList(more)
          ? value.concat(more)
          : value,
      ] as const;
    });
  const { next } = incoming;

  return Object.fromEntries(typeof next === 'string'
    ? [...entries, [NEXT, next]]
    : entries);
}

const isSame = (one: JsonValue | undefined, other: JsonValue | undefined): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

// The items of the loaded list that come after the last item of its fresh first part.
function loadedTail(loaded: JsonValue | undefined, fresh: JsonValue | undefined) {
  if (!isComponentList(loaded) || !isComponentList(fresh) || loaded.length <= fresh.length)
    return [];

  const place = loaded.findIndex((item) => isSame(item, fresh.at(-1)));

  return place === -1
    ? []
    : loaded.slice(place + 1);
}

export function keepLoadedParts(loaded: Props, fresh: Props): Props {
  if (typeof fresh.next !== 'string')
    return fresh;

  const tails = Object.entries(loaded)
    .map(([name, value]) => [name, loadedTail(value, fresh[name])] as const)
    .filter(([, tail]) => tail.length > 0);

  if (tails.length === 0)
    return fresh;

  return appendProps(fresh, Object.fromEntries(typeof loaded.next === 'string'
    ? [...tails, [NEXT, loaded.next]]
    : tails));
}

// The fresh slot, with the next parts a list had already loaded. An answer to another question starts again.
export function withLoadedParts(loaded: ReadSlot, fresh: ReadSlot) {
  if (!isSame(loaded.key, fresh.key))
    return fresh;

  const components = fresh.components.map((component) => {
    const before = loaded.components.find(({ props }) => props.id === component.props.id);

    return before === undefined
      ? component
      : { ...component, props: keepLoadedParts(before.props, component.props) };
  });

  return { ...fresh, components } as const satisfies ReadSlot;
}
