// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { ShapeSpec } from './contract.ts';
import type { JsonValue } from './json.ts';

// What every set shares. Each shape is one const in the contract's own form;
// its TypeScript type is derived from that const, so a field list exists once.

export const wireShapes = {
  Accessibility: {
    fields: {
      busy: { type: 'boolean' },
      checked: { type: 'boolean' },
      current: { type: 'boolean' },
      description: { type: 'text' },
      disabled: { type: 'boolean' },
      expanded: { type: 'boolean' },
      hidden: { type: 'boolean' },
      label: { type: 'text' },
      labelledBy: { type: 'string' },
      level: { type: 'integer' },
      live: { type: 'string' },
      role: { type: 'string' },
      selected: { type: 'boolean' },
    },
  },
  ActionData: {
    fields: {
      body: { type: 'any' },
      confirm: { type: 'text' },
      items: { type: 'list<UiAction>' },
      kind: { type: 'string', required: true },
      method: { type: 'string' },
      sources: { type: 'list<MediaSource>' },
      target: { type: 'string', required: true },
      thenOpen: { type: 'string' },
    },
  },
  Change: {
    fields: {
      changed: { type: 'list<string>' },
      removed: { type: 'list<Removed>' },
      updated: { type: 'list<string>' },
    },
  },
  FieldOption: {
    fields: {
      disabled: { type: 'boolean' },
      label: { type: 'text', required: true },
      value: { type: 'string', required: true },
    },
  },
  FieldRule: {
    fields: {
      accept: { type: 'string' },
      max: { type: 'number' },
      maxDate: { type: 'string' },
      maxLength: { type: 'integer' },
      min: { type: 'number' },
      minDate: { type: 'string' },
      minLength: { type: 'integer' },
      multiple: { type: 'boolean' },
      name: { type: 'string', required: true },
      options: { type: 'list<FieldOption>' },
      pattern: { type: 'string' },
      placeholder: { type: 'text' },
      readOnly: { type: 'boolean' },
      required: { type: 'boolean' },
      step: { type: 'number' },
      type: { type: 'string' },
      value: { type: 'any' },
    },
  },
  FocusRule: {
    fields: {
      entry: { type: 'boolean' },
      focusable: { type: 'boolean' },
      group: { type: 'boolean' },
      order: { type: 'integer' },
      restore: { type: 'boolean' },
      trap: { type: 'boolean' },
    },
  },
  MediaSource: {
    fields: {
      key: { type: 'string', required: true },
      provider: { type: 'string', required: true },
    },
  },
  PageAnswer: {
    fields: {
      key: { type: 'list<string>', required: true },
      slots: { type: 'list<PageSlot>', required: true },
      title: { type: 'text' },
      words: { type: 'Translations' },
    },
  },
  PageSlot: {
    fields: {
      body: { type: 'any' },
      components: { type: 'list<component>', required: true },
      key: { type: 'list<string>', required: true },
      link: { type: 'string', required: true },
      plugin: { type: 'string' },
      update: { type: 'list<UpdateRule>' },
    },
  },
  Problem: {
    fields: {
      detail: { type: 'string' },
      errors: { type: 'list<ProblemError>' },
      instance: { type: 'string' },
      status: { type: 'integer', required: true },
      title: { type: 'string' },
      traceId: { type: 'string' },
      type: { type: 'string' },
    },
  },
  ProblemError: {
    fields: {
      detail: { type: 'string', required: true },
      pointer: { type: 'string', required: true },
    },
  },
  Removed: {
    fields: {
      data: { type: 'string' },
      shows: { type: 'string', required: true },
    },
  },
  Translations: {
    fields: {
      language: { type: 'string', required: true },
      texts: { type: 'map<string>', required: true },
    },
  },
  UiAction: {
    fields: {
      action: { type: 'ActionData', required: true },
      icon: { type: 'string' },
      id: { type: 'string', required: true },
      image: { type: 'string' },
      isDestructive: { type: 'boolean' },
      isDisabled: { type: 'boolean' },
      isOn: { type: 'boolean' },
      isPrimary: { type: 'boolean' },
      key: { type: 'string' },
      title: { type: 'text' },
      undo: { type: 'ActionData' },
    },
  },
  UpdateRule: {
    fields: {
      data: { type: 'string' },
      intervalMs: { type: 'integer' },
      when: { type: 'string', required: true },
    },
  },
  WriteAnswer: {
    fields: {
      change: { type: 'Change' },
      message: { type: 'text' },
      status: { type: 'string', required: true },
      words: { type: 'Translations' },
    },
  },
} as const satisfies Readonly<Record<string, ShapeSpec>>;

// The four abilities that every component of every set has, and the type of each.
export const baseProps = {
  a11y: 'Accessibility',
  field: 'FieldRule',
  focus: 'FocusRule',
  on: 'map<ActionData>',
} as const;

export type Text = string | {
  readonly key: string;
  readonly values?: Readonly<Record<string, JsonValue>>;
};

export interface ComponentData {
  readonly component: string;
  readonly props: Readonly<Record<string, JsonValue>>;
}

type WireShapes = typeof wireShapes;

type OptionalKeys<F> = {
  [K in keyof F]: F[K] extends { readonly required: true } ? never : K;
}[keyof F];

type RequiredKeys<F> = Exclude<keyof F, OptionalKeys<F>>;

type FieldType<F> = F extends { readonly type: infer K } ? KindType<K> : never;

type FieldsType<F> = {
  readonly [K in RequiredKeys<F>]: FieldType<F[K]>;
} & {
  readonly [K in OptionalKeys<F>]?: FieldType<F[K]>;
};

type KindType<K> = K extends 'string' | 'dateTime' ? string
  : K extends 'integer' | 'number' ? number
    : K extends 'boolean' ? boolean
      : K extends 'any' ? JsonValue
        : K extends 'text' ? Text
          : K extends 'component' ? ComponentData
            : K extends `list<${infer Item}>` ? readonly KindType<Item>[]
              : K extends `map<${infer Item}>` ? Readonly<Record<string, KindType<Item>>>
                : K extends keyof WireTypes ? WireTypes[K]
                  : never;

export type WireTypes = {
  readonly [N in keyof WireShapes]: FieldsType<WireShapes[N]['fields']>;
};

export type Accessibility = WireTypes['Accessibility'];
export type ActionData = WireTypes['ActionData'];
export type Change = WireTypes['Change'];
export type FieldOption = WireTypes['FieldOption'];
export type FieldRule = WireTypes['FieldRule'];
export type FocusRule = WireTypes['FocusRule'];
export type MediaSource = WireTypes['MediaSource'];
export type PageAnswer = WireTypes['PageAnswer'];
export type PageSlot = WireTypes['PageSlot'];
export type ProblemError = WireTypes['ProblemError'];
export type Removed = WireTypes['Removed'];
export type Translations = WireTypes['Translations'];
export type UiAction = WireTypes['UiAction'];
export type UpdateRule = WireTypes['UpdateRule'];
export type WriteAnswer = WireTypes['WriteAnswer'];

export type OnMap = Readonly<Record<string, ActionData>>;

export type BaseProps = {
  readonly [K in keyof typeof baseProps]?: KindType<(typeof baseProps)[K]>;
};
