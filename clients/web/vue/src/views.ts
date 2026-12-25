// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type {
  JsonValue,
  OnMap,
  PageSnapshot,
  PageStore,
  ReadComponent,
  ReadSlot,
} from '@nomercy-entertainment/rune';
import {
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  onScopeDispose,
  shallowRef,
  watch,
  type ShallowRef,
  type VNode,
} from 'vue';
import { eventListeners } from './events.ts';
import { useRune } from './plugin.ts';

type JsonRecord = { readonly [key: string]: JsonValue };

const isRecord = (value: JsonValue | undefined): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// A component inside the props of another: { component, props }, read by the store or not.
function asComponent(value: JsonValue | undefined): ReadComponent | undefined {
  if (!isRecord(value))
    return undefined;

  const { component, props, known, usable } = value;

  if (typeof component !== 'string' || !isRecord(props))
    return undefined;

  return known === false
    ? {
        component,
        props,
        known: false,
      }
    : {
        component,
        props,
        known: true,
        usable: usable !== false,
      };
}

// The components a prop holds: one component, or a list of them. Nothing when the prop holds something else.
function componentsOf(value: JsonValue | undefined): readonly ReadComponent[] | undefined {
  const one = asComponent(value);

  if (one !== undefined)
    return [one];

  if (!Array.isArray(value) || value.length === 0)
    return undefined;

  const all = value.map(asComponent);
  const found = all.filter((item) => item !== undefined);

  return found.length === all.length
    ? found
    : undefined;
}

const keyOf = (data: ReadComponent, index: number): string | number => {
  const { id } = data.props;

  return typeof id === 'string'
    ? id
    : index;
};

// The snapshot of the page store as a ref that follows it.
export function usePageSnapshot(store: PageStore): ShallowRef<PageSnapshot> {
  const snapshot = shallowRef(store.getSnapshot());

  onScopeDispose(store.subscribe((next) => {
    snapshot.value = next;
  }));

  return snapshot;
}

// One component from the store. It finds the view in the registry and gives it `props`; a prop that
// holds components becomes a slot of the view with the name of the prop.
export const RuneNode = defineComponent((props: { data: ReadComponent }) => {
  const { registry, client } = useRune();

  return () => {
    const { data } = props;
    const usable = data.known && data.usable && registry.has(data.component);

    if (!usable) {
      return h(registry.fallbackView(), { component: data.component, props: data.props });
    }

    const slots = Object.fromEntries(Object.entries(data.props).flatMap(([name, value]) => {
      const children = componentsOf(value);

      return children === undefined
        ? []
        : [[name, (): VNode[] => children.map((child, index) =>
            h(RuneNode, { data: child, key: keyOf(child, index) }))]];
    }));

    // The store checked `on` against the contract: a map of actions.
    const events = eventListeners(data.props.on as OnMap | undefined, client.run);

    return h(registry.resolve(data.component), { props: data.props, ...events }, slots);
  };
}, { props: ['data'] });

// The components of one slot, each on its id.
export const RuneSlot = defineComponent((props: { slot: ReadSlot }) => () =>
  props.slot.components.map((data, index) => h(RuneNode, { data, key: keyOf(data, index) })), { props: ['slot'] });

// A page: opens its link on mount and closes on unmount.
// Slots: `loading` while there is no page, `failed` with `{ message, httpStatus, retry }` when it did not open.
// `default` with `{ slots }`: the app lays the page's slots out itself (each with RuneSlot); with none, they follow each other.
export const RunePage = defineComponent((props: { link: string }, { slots }) => {
  const { client } = useRune();
  const snapshot = usePageSnapshot(client.store);
  // The store can still hold the page before when this one draws first.
  const opened = shallowRef<string>();

  const open = (link: string): void => {
    void client.open(link);
    opened.value = link;
  };

  onMounted(() => {
    open(props.link);
  });

  watch(() => props.link, open);

  onBeforeUnmount(() => {
    client.close();
  });

  return () => {
    if (opened.value !== props.link)
      return slots.loading?.();

    const { page, state } = snapshot.value;

    if (page !== undefined) {
      const own = slots.default?.({ slots: page.slots });

      return own ?? page.slots.map((slot) => h(RuneSlot, { slot, key: slot.link }));
    }

    return state.status === 'failed'
      ? slots.failed?.({
          message: state.message,
          httpStatus: state.httpStatus,
          retry: state.retry,
        })
      : slots.loading?.();
  };
}, { props: ['link'] });
