// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { ReadComponent } from '@nomercy-entertainment/rune';
import { defineComponent, onMounted, type Component } from 'vue';
import { useRune } from './plugin.ts';

// Which view draws which component of a set, by the name the contract gives it.
export interface Registry {
  register: (wireName: string, view: Component) => void;
  has: (wireName: string) => boolean;
  // The view of a name, or the fallback when the name has none.
  resolve: (wireName: string) => Component;
  // The view for a component that is unknown or unusable. It gets `component` and `props`.
  fallback: (view: Component) => void;
  fallbackView: () => Component;
}

// Draws nothing, and tells the page store that a component had no view.
export const reportingFallback = defineComponent((props: { component: string; props: ReadComponent['props'] }) => {
  const { client } = useRune();

  onMounted(() => {
    const { id } = props.props;

    client.store.addProblem({
      kind: 'unknownComponent',
      path: typeof id === 'string'
        ? id
        : props.component,
      message: `no usable view is registered for the component '${props.component}'`,
    });
  });

  return () => null;
}, { props: ['component', 'props'] });

export function createRegistry() {
  const views = new Map<string, Component>();
  let fallbackComponent: Component = reportingFallback;

  return {
    register(wireName, view) {
      views.set(wireName, view);
    },
    has: (wireName) => views.has(wireName),
    resolve: (wireName) => views.get(wireName) ?? fallbackComponent,
    fallback(view) {
      fallbackComponent = view;
    },
    fallbackView: () => fallbackComponent,
  } as const satisfies Registry;
}
