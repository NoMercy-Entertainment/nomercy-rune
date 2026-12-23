// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type {
  Accessibility,
  ActionContext,
  ActionData,
  BaseProps,
  FieldRule,
  FocusRule,
  JsonValue,
  OnMap,
  RunResult,
  Text,
  UiAction,
} from '@nomercy-entertainment/rune';
import { fieldErrors } from '@nomercy-entertainment/rune';
import {
  computed,
  getCurrentInstance,
  inject,
  nextTick,
  onScopeDispose,
  provide,
  shallowRef,
  toValue,
  watch,
  type ComponentPublicInstance,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
  type Ref,
  type ShallowRef,
} from 'vue';
import { pageTimers, useMenuRequest, useRune, type Timers, type Translate } from './plugin.ts';

// What a view puts on its root element: v-bind="attrs" and v-bind="listeners", or h(tag, { ...attrs, ...listeners }).
export type Listener = (event: Event) => void;
export type Listeners = Readonly<Record<string, Listener>>;
export type RefTarget = Element | ComponentPublicInstance | null;
export type ElementHook = (element: RefTarget) => void;
export type AttrValue = string | number | boolean | undefined | ElementHook;
export type Attrs = Readonly<Record<string, AttrValue>>;

type Pair = readonly [string, Listener];

// One handler for each event name: the parts of a binding share events (keydown, click).
function joinPairs(pairs: readonly Pair[]): Listeners {
  const grouped = new Map<string, Listener[]>();

  for (const [name, listener] of pairs) {
    grouped.set(name, [...grouped.get(name) ?? [], listener]);
  }

  return Object.fromEntries([...grouped].map(([name, list]) => [name, (event: Event): void => {
    for (const listener of list) {
      listener(event);
    }
  }]));
}

export const mergeListeners = (...sets: readonly Listeners[]): Listeners =>
  joinPairs(sets.flatMap((set) => Object.entries(set)));

export function mergeAttrs(...sets: readonly Attrs[]): Attrs {
  return Object.fromEntries(sets.flatMap((set) =>
    Object.entries(set).filter(([, value]) => value !== undefined)));
}

const asElement = (value: RefTarget): Element | undefined =>
  value instanceof Element
    ? value
    : undefined;

const asHtml = (value: RefTarget): HTMLElement | undefined =>
  value instanceof HTMLElement
    ? value
    : undefined;

// ---- on ------------------------------------------------------------------------------------

export interface InteractionActions {
  // `undefined`: nothing ran (a form that is not valid, or one that is busy).
  readonly run: (action: ActionData, context: ActionContext) => Promise<RunResult | undefined>;
  readonly disabled?: MaybeRefOrGetter<boolean>;
  readonly onResult?: (result: RunResult, trigger: string) => void;
}

export interface InteractionOptions {
  // How long a pointer is held for `longPress`.
  readonly longPressMs?: number;
  // How far a pointer travels for `swipe:<direction>`, in pixels.
  readonly swipeThreshold?: number;
  // The timer for `longPress`. Defaults to the timer of the page.
  readonly timers?: Timers;
}

export interface Interactions {
  readonly listeners: ComputedRef<Listeners>;
  readonly attrs: ComputedRef<Attrs>;
  // The ref of the root element: `visible` and the timers need it.
  readonly element: ElementHook;
  // The ref of the element at the end of a list: `nearEnd` runs when it scrolls near.
  readonly sentinel: ElementHook;
  // Runs the action of a trigger by hand: a form does it for Enter.
  readonly fire: (trigger: string) => void;
}

const NATIVE_PRESS = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY']);

const isNativePress = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && NATIVE_PRESS.has(target.tagName);

// Runs `fire` when the element scrolls into view. `once`: only the first time.
function watchView(active: () => boolean, fire: () => void, once: boolean) {
  let target: Element | undefined;
  let observer: IntersectionObserver | undefined;
  let done = false;

  const sync = (): void => {
    observer?.disconnect();
    observer = undefined;

    if (target === undefined || done || !active()) return;

    observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;

      fire();

      if (once) {
        done = true;
        observer?.disconnect();
      }
    });

    observer.observe(target);
  };

  watch(active, sync);

  const hook: ElementHook = (value) => {
    const next = asElement(value);

    if (next === target) return;

    target = next;
    done = false;
    sync();
  };

  return hook;
}

type Swipe = 'left' | 'right' | 'up' | 'down';

function swipeOf(dx: number, dy: number, threshold: number): Swipe | undefined {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold)
    return undefined;

  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx < 0
      ? 'left'
      : 'right';
  }

  return dy < 0
    ? 'up'
    : 'down';
}

export function useInteractions(
  on: MaybeRefOrGetter<OnMap | undefined>,
  actions: InteractionActions,
  options: InteractionOptions = {},
) {
  const { longPressMs = 500, swipeThreshold = 50, timers = pageTimers } = options;
  const map = computed(() => toValue(on) ?? {});
  const names = computed(() => Object.keys(map.value));
  const has = (trigger: string): boolean => map.value[trigger] !== undefined;
  const blocked = (): boolean => toValue(actions.disabled) === true;

  const fire = (trigger: string): void => {
    const action = map.value[trigger];

    if (action === undefined || blocked()) return;

    void actions.run(action, { trigger }).then((result) => {
      if (result !== undefined) {
        actions.onResult?.(result, trigger);
      }
    });
  };

  let timer: number | undefined;
  let start: { readonly x: number; readonly y: number } | undefined;
  let longFired = false;

  const stopTimer = (): void => {
    if (timer !== undefined) {
      timers.clear(timer);
    }

    timer = undefined;
  };

  const down: Listener = (event) => {
    if (!(event instanceof PointerEvent)) return;

    start = { x: event.clientX, y: event.clientY };
    longFired = false;
    stopTimer();

    if (has('longPress') && !blocked()) {
      timer = timers.set(() => {
        longFired = true;
        fire('longPress');
      }, longPressMs);
    }
  };

  const up: Listener = (event) => {
    stopTimer();

    if (!(event instanceof PointerEvent) || start === undefined) return;

    const swipe = swipeOf(event.clientX - start.x, event.clientY - start.y, swipeThreshold);

    start = undefined;

    if (swipe !== undefined) {
      fire(`swipe:${swipe}`);
    }
  };

  const key: Listener = (event) => {
    if (!(event instanceof KeyboardEvent)) return;

    if (has('press') && (event.key === 'Enter' || event.key === ' ') && !isNativePress(event.target)) {
      event.preventDefault();
      fire('press');
    }

    for (const name of names.value) {
      if (name.startsWith('key:') && name.slice(4).toLowerCase() === event.key.toLowerCase()) {
        fire(name);
      }
    }
  };

  const click: Listener = () => {
    if (longFired) {
      longFired = false;

      return;
    }

    fire('press');
  };

  const stop = (trigger: string): Listener => (event) => {
    event.preventDefault();
    fire(trigger);
  };

  const plain = (trigger: string): Listener => () => {
    fire(trigger);
  };

  const listeners = computed(() => {
    const pairs: Pair[] = [];

    const add = (trigger: string, event: string, listener: Listener): void => {
      if (has(trigger)) {
        pairs.push([event, listener]);
      }
    };

    const keyed = names.value.some((name) => name.startsWith('key:'));
    const swiped = names.value.some((name) => name.startsWith('swipe:'));

    add('press', 'onClick', click);
    add('secondary', 'onContextmenu', stop('secondary'));
    add('focus', 'onFocus', plain('focus'));
    add('blur', 'onBlur', plain('blur'));
    add('hover', 'onPointerenter', plain('hover'));
    add('change', 'onChange', plain('change'));
    add('submit', 'onSubmit', stop('submit'));
    add('drag', 'onDragstart', plain('drag'));

    add('drop', 'onDragover', (event) => {
      event.preventDefault();
    });

    add('drop', 'onDrop', stop('drop'));

    if (has('press') || keyed) {
      pairs.push(['onKeydown', key]);
    }

    if (has('longPress') || swiped) {
      pairs.push(['onPointerdown', down], ['onPointerup', up], ['onPointercancel', stopTimer]);
    }

    return joinPairs(pairs);
  });

  const attrs = computed(() => ({
    draggable: has('drag')
      ? 'true'
      : undefined,
    tabindex: has('press') || names.value.some((name) => name.startsWith('key:'))
      ? 0
      : undefined,
  }) as const satisfies Attrs);

  const visible = watchView(() => has('visible') && !blocked(), () => {
    fire('visible');
  }, true);
  const sentinel = watchView(() => has('nearEnd') && !blocked(), () => {
    fire('nearEnd');
  }, false);

  const element: ElementHook = (value) => {
    visible(value);

    if (value === null) {
      stopTimer();
    }
  };

  return {
    listeners,
    attrs,
    element,
    sentinel,
    fire,
  } as const satisfies Interactions;
}

// ---- a11y ----------------------------------------------------------------------------------

export interface A11yOptions {
  readonly translate: Translate;
  // The id of the component: a `labelledBy` names a part of the same slot.
  readonly id?: MaybeRefOrGetter<string | undefined>;
}

// The roles of the contract (Roles) that ARIA writes in another form. Other roles pass as they are.
const ROLES = {
  image: 'img',
  listItem: 'listitem',
  menuItem: 'menuitem',
  tabList: 'tablist',
  tabPanel: 'tabpanel',
  textBox: 'textbox',
  progress: 'progressbar',
} as const satisfies Readonly<Record<string, string>>;

const ariaRoles = new Map<string, string>(Object.entries(ROLES));

const state = (value: boolean | undefined): string | undefined =>
  value === undefined
    ? undefined
    : String(value);

// "heading" in the slot "/page/part#item" is "/page/part#heading".
function partId(own: string | undefined, part: string): string {
  const slot = own?.split('#')[0];

  return part.includes('#') || slot === undefined || (slot === own && !own.includes('#'))
    ? part
    : `${slot}#${part}`;
}

export function useA11y(a11y: MaybeRefOrGetter<Accessibility | undefined>, options: A11yOptions) {
  const { translate } = options;

  const attrs = computed(() => {
    const rule = toValue(a11y);

    if (rule === undefined)
      return {} as const satisfies Attrs;

    const text = (value: Text | undefined): string | undefined =>
      value === undefined
        ? undefined
        : translate(value);

    return {
      role: rule.role === undefined
        ? undefined
        : ariaRoles.get(rule.role) ?? rule.role,
      'aria-label': text(rule.label),
      'aria-description': text(rule.description),
      'aria-level': rule.level,
      'aria-selected': state(rule.selected),
      'aria-checked': state(rule.checked),
      'aria-expanded': state(rule.expanded),
      'aria-disabled': state(rule.disabled),
      'aria-busy': state(rule.busy),
      'aria-current': state(rule.current),
      'aria-hidden': state(rule.hidden),
      'aria-live': rule.live,
      'aria-labelledby': rule.labelledBy === undefined
        ? undefined
        : partId(toValue(options.id), rule.labelledBy),
    } as const satisfies Attrs;
  });

  return { attrs, disabled: computed(() => toValue(a11y)?.disabled === true) };
}

// ---- focus ---------------------------------------------------------------------------------

// True inside a focus group: a focusable component there is off the tab order until the group lets it in.
const IN_GROUP: InjectionKey<Ref<boolean>> = Symbol('rune-in-group');

const TABBABLE = 'a[href],button,input,select,textarea,[tabindex]';

const tabbables = (root: Element): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(TABBABLE)].filter((item) => item.tabIndex >= 0);

// The focusable members of a group, by `order` and then by place in the page.
function membersOf(group: Element): HTMLElement[] {
  const found = [...group.querySelectorAll<HTMLElement>('[data-rune-focusable]')];

  return found
    .map((item, place) => ({
      item,
      place,
      order: Number(item.dataset.runeOrder ?? 0),
    }))
    .sort((left, right) => left.order - right.order || left.place - right.place)
    .map((member) => member.item);
}

// Roving tabindex: one member is in the tab order, the others are reached with the arrow keys.
function rove(group: Element, current: HTMLElement | undefined): void {
  for (const member of membersOf(group)) {
    member.tabIndex = member === current
      ? 0
      : -1;
  }
}

const STEPS = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
} as const satisfies Readonly<Record<string, number>>;

const arrowSteps = new Map<string, number>(Object.entries(STEPS));

function nextIndex(key: string, at: number, count: number): number | undefined {
  if (key === 'Home')
    return 0;

  if (key === 'End')
    return count - 1;

  const step = arrowSteps.get(key);

  return step === undefined
    ? undefined
    : Math.min(count - 1, Math.max(0, at + step));
}

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement;

function moveInGroup(event: Event): void {
  const group = event.currentTarget;

  if (!(event instanceof KeyboardEvent) || !(group instanceof HTMLElement)) return;

  if (isTyping(event.target)) return;

  const members = membersOf(group);
  const active = event.target instanceof HTMLElement
    ? event.target.closest<HTMLElement>('[data-rune-focusable]')
    : null;
  const next = nextIndex(event.key, active === null
    ? -1
    : members.indexOf(active), members.length);

  if (next === undefined) return;

  event.preventDefault();
  members[next]?.focus();
}

function keepInside(event: Event): void {
  const root = event.currentTarget;

  if (!(event instanceof KeyboardEvent) || event.key !== 'Tab' || !(root instanceof HTMLElement)) return;

  const stops = tabbables(root);
  const first = stops[0];
  const last = stops.at(-1);
  const { activeElement } = document;
  const outside = !root.contains(activeElement);

  if (first === undefined || last === undefined) {
    event.preventDefault();

    return;
  }

  if (event.shiftKey && (activeElement === first || outside)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (activeElement === last || outside)) {
    event.preventDefault();
    first.focus();
  }
}

function sync(event: Event): void {
  const group = event.currentTarget;

  if (group instanceof HTMLElement && event.target instanceof HTMLElement) {
    const member = event.target.closest<HTMLElement>('[data-rune-focusable]');

    if (member !== null) {
      rove(group, member);
    }
  }
}

// A member of a group is off the tab order: the group lets one in.
function tabindexOf(focusable: boolean | undefined, member: boolean): number | undefined {
  if (focusable === undefined)
    return undefined;

  return focusable && !member
    ? 0
    : -1;
}

export function useFocus(focus: MaybeRefOrGetter<FocusRule | undefined>) {
  const inside = getCurrentInstance() === null
    ? undefined
    : inject(IN_GROUP, undefined);
  const rule = (): FocusRule => toValue(focus) ?? {};
  const inGroup = computed(() => !rule().trap && (rule().group === true || inside?.value === true));

  if (getCurrentInstance() !== null) {
    provide(IN_GROUP, inGroup);
  }

  const attrs = computed(() => {
    const { focusable, group, entry, trap, order } = rule();

    return {
      tabindex: tabindexOf(focusable, inGroup.value && group !== true),
      'data-rune-focusable': focusable === true
        ? ''
        : undefined,
      'data-rune-group': group === true
        ? ''
        : undefined,
      'data-rune-entry': entry === true
        ? ''
        : undefined,
      'data-rune-trap': trap === true
        ? ''
        : undefined,
      'data-rune-order': order,
    } as const satisfies Attrs;
  });

  const listeners = computed(() => {
    const { group, trap } = rule();
    const pairs: Pair[] = [];

    if (group === true) {
      pairs.push(['onKeydown', moveInGroup], ['onFocusin', sync]);
    }

    if (trap === true) {
      pairs.push(['onKeydown', keepInside]);
    }

    return joinPairs(pairs);
  });

  let root: HTMLElement | undefined;
  let before: HTMLElement | undefined;

  const opened = (element: HTMLElement): void => {
    const { group, trap, restore } = rule();
    const entry = element.querySelector<HTMLElement>('[data-rune-focusable][data-rune-entry]');

    if (group === true) {
      rove(element, entry ?? membersOf(element)[0]);
    }

    if (trap === true || restore === true) {
      before = asHtml(document.activeElement);
    }

    if (trap === true) {
      (entry ?? tabbables(element)[0])?.focus();
    }
  };

  const closed = (): void => {
    if (rule().restore === true && before?.isConnected === true) {
      before.focus();
    }

    before = undefined;
  };

  const element: ElementHook = (value) => {
    const next = asHtml(value);

    if (next === root) return;

    if (root !== undefined) {
      closed();
    }

    root = next;

    if (next !== undefined) {
      opened(next);
    }
  };

  return {
    attrs,
    listeners,
    element,
  };
}

// ---- field ---------------------------------------------------------------------------------

export type FieldElement = 'input' | 'textarea' | 'select';

// What a kit draws for a field type, as data: the kit picks the element.
export interface FieldSemantics {
  readonly element: FieldElement;
  readonly inputType: string | undefined;
}

const TEXT = { element: 'input', inputType: 'text' } as const satisfies FieldSemantics;

const SEMANTICS = {
  text: TEXT,
  number: { element: 'input', inputType: 'number' },
  date: { element: 'input', inputType: 'date' },
  time: { element: 'input', inputType: 'time' },
  dateTime: { element: 'input', inputType: 'datetime-local' },
  color: { element: 'input', inputType: 'color' },
  email: { element: 'input', inputType: 'email' },
  url: { element: 'input', inputType: 'url' },
  password: { element: 'input', inputType: 'password' },
  search: { element: 'input', inputType: 'search' },
  phone: { element: 'input', inputType: 'tel' },
  toggle: { element: 'input', inputType: 'checkbox' },
  choice: { element: 'select', inputType: undefined },
  file: { element: 'input', inputType: 'file' },
  range: { element: 'input', inputType: 'range' },
  longText: { element: 'textarea', inputType: undefined },
} as const satisfies Readonly<Record<string, FieldSemantics>>;

const semanticsOf = new Map<string, FieldSemantics>(Object.entries(SEMANTICS));

export type FieldRuleName = 'required' | 'min' | 'max' | 'minDate' | 'maxDate' | 'minLength' | 'maxLength' | 'pattern' | 'step';

export interface FieldError {
  // The rule that failed, or `server` for a text the server gave for this field.
  readonly rule: FieldRuleName | 'server';
  readonly message: string | undefined;
}

export interface FieldOptions {
  readonly translate: Translate;
  // Texts for wrong fields by field name, from a write answer.
  readonly errors?: MaybeRefOrGetter<Readonly<Record<string, Text>> | undefined>;
  // A disabled field is left out of a submit.
  readonly disabled?: MaybeRefOrGetter<boolean>;
}

// What a form scope knows of one field under it.
interface ScopeEntry {
  readonly rule: () => FieldRule | undefined;
  readonly value: () => JsonValue;
  readonly disabled: () => boolean;
  readonly element: () => HTMLElement | undefined;
  readonly touch: () => void;
}

// The nearest component with `on.submit` above a field.
interface FormScope {
  readonly entries: Set<ScopeEntry>;
  readonly busy: ShallowRef<boolean>;
}

const FORM_SCOPE: InjectionKey<FormScope> = Symbol('rune-form-scope');

const isEmpty = (value: JsonValue): boolean =>
  value === null || value === '' || value === false || (Array.isArray(value) && value.length === 0);

function numberOf(value: JsonValue): number | undefined {
  const number = typeof value === 'string' && value.trim() !== ''
    ? Number(value)
    : value;

  return typeof number === 'number' && !Number.isNaN(number)
    ? number
    : undefined;
}

function fits(pattern: string, text: string): boolean {
  try {
    return new RegExp(`^(?:${pattern})$`, 'u').test(text);
  } catch {
    return true;
  }
}

// A date, a time and a dateTime are written so that text order is time order. Compare the part both have:
// "2026-01-15T09:30" is not before "2026-01-15T09:30:00".
const before = (one: string, other: string): boolean => {
  const length = Math.min(one.length, other.length);

  return one.slice(0, length) < other.slice(0, length);
};

const onStep = (value: number, base: number, step: number): boolean => {
  const steps = (value - base) / step;

  return Math.abs(steps - Math.round(steps)) < 1e-7;
};

// The rules of a field that the value breaks.
export function validateField(rule: FieldRule, value: JsonValue): FieldRuleName[] {
  const failed: FieldRuleName[] = [];
  const number = numberOf(value);
  const text = typeof value === 'string' && value !== ''
    ? value
    : undefined;

  if (rule.required === true && isEmpty(value)) {
    failed.push('required');
  }

  if (number !== undefined && rule.min !== undefined && number < rule.min) {
    failed.push('min');
  }

  if (number !== undefined && rule.max !== undefined && number > rule.max) {
    failed.push('max');
  }

  if (text !== undefined && rule.minDate !== undefined && before(text, rule.minDate)) {
    failed.push('minDate');
  }

  if (text !== undefined && rule.maxDate !== undefined && before(rule.maxDate, text)) {
    failed.push('maxDate');
  }

  const { step } = rule;

  const base = rule.min ?? 0;

  if (number !== undefined && step !== undefined && step > 0 && !onStep(number, base, step)) {
    failed.push('step');
  }

  if (text !== undefined && rule.minLength !== undefined && text.length < rule.minLength) {
    failed.push('minLength');
  }

  if (text !== undefined && rule.maxLength !== undefined && text.length > rule.maxLength) {
    failed.push('maxLength');
  }

  if (text !== undefined && rule.pattern !== undefined && !fits(rule.pattern, text)) {
    failed.push('pattern');
  }

  return failed;
}

// The value a native control holds now.
function valueOf(target: EventTarget | null): JsonValue | undefined {
  if (target instanceof HTMLInputElement) {
    if (target.type === 'checkbox')
      return target.checked;

    if (target.type === 'number' || target.type === 'range') {
      return Number.isNaN(target.valueAsNumber)
        ? null
        : target.valueAsNumber;
    }

    return target.type === 'file'
      ? Array.from(target.files ?? [], (file) => file.name)
      : target.value;
  }

  if (target instanceof HTMLSelectElement) {
    return target.multiple
      ? Array.from(target.selectedOptions, (option) => option.value)
      : target.value;
  }

  return target instanceof HTMLTextAreaElement
    ? target.value
    : undefined;
}

export function useField(field: MaybeRefOrGetter<FieldRule | undefined>, options: FieldOptions) {
  const { translate } = options;
  const value = shallowRef<JsonValue>(toValue(field)?.value ?? null);
  const touched = shallowRef(false);
  const own = shallowRef<string | undefined>(undefined);
  // The errors object the user answered by typing: it does not come back until a new one arrives.
  const dismissed = shallowRef<Readonly<Record<string, Text>> | undefined>(undefined);

  watch(() => JSON.stringify(toValue(field)?.value ?? null), () => {
    value.value = toValue(field)?.value ?? null;
  });

  const semantics = computed<FieldSemantics>(() =>
    semanticsOf.get(toValue(field)?.type ?? 'text') ?? TEXT);

  const serverMessage = computed(() => {
    const name = toValue(field)?.name;
    const given = toValue(options.errors);
    const text = name === undefined || given === undefined || given === dismissed.value
      ? undefined
      : given[name];

    return own.value ?? (text === undefined
      ? undefined
      : translate(text));
  });

  const errors = computed(() => {
    const rule = toValue(field);
    const failed = rule === undefined
      ? []
      : validateField(rule, value.value).map((name) => ({ rule: name, message: undefined }));

    return serverMessage.value === undefined
      ? failed
      : [...failed, { rule: 'server', message: serverMessage.value }] as const satisfies readonly FieldError[];
  });

  const invalid = computed(() =>
    serverMessage.value !== undefined || (touched.value && errors.value.length > 0));

  const attrs = computed(() => {
    const rule = toValue(field);

    if (rule === undefined)
      return {} as const satisfies Attrs;

    return {
      name: rule.name,
      type: semantics.value.inputType,
      required: rule.required === true
        ? true
        : undefined,
      min: rule.min ?? rule.minDate,
      max: rule.max ?? rule.maxDate,
      minlength: rule.minLength,
      maxlength: rule.maxLength,
      pattern: rule.pattern,
      step: rule.step,
      readonly: rule.readOnly === true
        ? true
        : undefined,
      multiple: rule.multiple === true
        ? true
        : undefined,
      placeholder: rule.placeholder === undefined
        ? undefined
        : translate(rule.placeholder),
      accept: rule.accept,
      'aria-invalid': invalid.value
        ? 'true'
        : undefined,
    } as const satisfies Attrs;
  });

  const write: Listener = (event) => {
    const next = valueOf(event.target);

    touched.value = true;

    if (next !== undefined) {
      value.value = next;
      own.value = undefined;
      dismissed.value = toValue(options.errors);
    }
  };

  const leave: Listener = () => {
    touched.value = true;
  };

  const listeners = computed<Listeners>(() => joinPairs(toValue(field) === undefined
    ? []
    : [['onInput', write], ['onChange', write], ['onBlur', leave]]));

  const choices = computed(() => (toValue(field)?.options ?? []).map((option) => ({
    value: option.value,
    label: translate(option.label),
    disabled: option.disabled === true,
  })));

  let root: HTMLElement | undefined;

  const element: ElementHook = (target) => {
    root = asHtml(target);
  };

  const scope = getCurrentInstance() === null
    ? undefined
    : inject(FORM_SCOPE, undefined);

  if (scope !== undefined) {
    const entry = {
      rule: () => toValue(field),
      value: () => value.value,
      disabled: () => toValue(options.disabled) === true,
      element: () => root,
      touch: () => {
        touched.value = true;
      },
    } as const satisfies ScopeEntry;

    scope.entries.add(entry);

    onScopeDispose(() => {
      scope.entries.delete(entry);
    });
  }

  return {
    element,
    name: computed(() => toValue(field)?.name),
    value,
    semantics,
    options: choices,
    attrs,
    listeners,
    errors,
    touched,
    setErrors(given: Readonly<Record<string, Text>>): void {
      const name = toValue(field)?.name;
      const text = name === undefined
        ? undefined
        : given[name];

      own.value = text === undefined
        ? undefined
        : translate(text);
    },
  };
}

// ---- actions and menu ----------------------------------------------------------------------

export interface ActionBinding {
  readonly id: string;
  readonly title: string | undefined;
  readonly icon: string | undefined;
  // The address of a picture to draw in place of the icon.
  readonly image: string | undefined;
  // What a press runs: a view reads its kind (a menu opens), an app its sources.
  readonly action: ActionData;
  readonly isPrimary: boolean;
  readonly isDestructive: boolean;
  readonly isDisabled: boolean;
  // A toggle: whether it is on now. A plain button has `undefined`.
  readonly isOn: boolean | undefined;
  // `disabled` and the aria attributes (disabled, pressed, haspopup, keyshortcuts): v-bind it on
  // the button.
  readonly attrs: Attrs;
  // Runs the action on press: v-bind it on the button.
  readonly listeners: Listeners;
  // A disabled action does not run: this gives `undefined`.
  readonly run: () => Promise<RunResult | undefined>;
}

// The kind of an action that opens a list of other actions.
const MENU = 'menu';

type UiActionList = MaybeRefOrGetter<readonly UiAction[] | undefined>;

const isTextEntry = (target: EventTarget | null): boolean =>
  isTyping(target) || (target instanceof HTMLElement && target.isContentEditable);

function useActionList(source: UiActionList, ran?: () => void) {
  const { client, translate } = useRune();

  // The toggles the user flipped, by id. A new list from the server drops them: its `isOn` wins.
  const flipped = shallowRef<ReadonlyMap<string, boolean>>(new Map());

  watch(() => toValue(source), () => {
    flipped.value = new Map();
  });

  const isOnOf = (item: UiAction): boolean | undefined =>
    item.isOn === undefined
      ? undefined
      : flipped.value.get(item.id) ?? item.isOn;

  const run = async (item: UiAction, trigger: string): Promise<RunResult | undefined> => {
    if (item.isDisabled === true)
      return undefined;

    ran?.();

    const isOn = isOnOf(item);
    const undoes = isOn === true && item.undo !== undefined;
    const result = await client.run(undoes
      ? item.undo
      : item.action, { trigger, action: item.id });

    // A toggle that is on and has no `undo` runs its action again and stays on.
    if (result.status === 'ok' && (isOn === false || undoes)) {
      flipped.value = new Map(flipped.value).set(item.id, !isOn);
    }

    return result;
  };

  const items = computed<ActionBinding[]>(() => (toValue(source) ?? []).map((item) => {
    const isDisabled = item.isDisabled === true;
    const isOn = isOnOf(item);
    const press = async (): Promise<RunResult | undefined> => run(item, 'press');

    return {
      id: item.id,
      title: item.title === undefined
        ? undefined
        : translate(item.title),
      icon: item.icon,
      image: item.image,
      action: item.action,
      isPrimary: item.isPrimary === true,
      isDestructive: item.isDestructive === true,
      isDisabled,
      isOn,
      attrs: {
        disabled: isDisabled
          ? true
          : undefined,
        'aria-disabled': isDisabled
          ? 'true'
          : undefined,
        'aria-pressed': isOn === undefined
          ? undefined
          : String(isOn),
        'aria-haspopup': item.action.kind === MENU
          ? 'menu'
          : undefined,
        'aria-keyshortcuts': item.key,
      },
      listeners: {
        onClick: () => {
          void press();
        },
      },
      run: press,
    };
  }));

  // One listener for the root of the component: the key of an action runs it.
  const shortcuts: Listener = (event) => {
    if (!(event instanceof KeyboardEvent) || isTextEntry(event.target)) return;

    const hit = (toValue(source) ?? []).find((item) =>
      item.key !== undefined && item.key.toLowerCase() === event.key.toLowerCase());

    if (hit === undefined || hit.isDisabled === true) return;

    event.preventDefault();
    void run(hit, 'key');
  };

  return { items, shortcuts };
}

// The `actions` of a component, as data for its buttons.
export function useActions(actions: UiActionList) {
  return useActionList(actions);
}

// What the opener and the list of a menu take. `ref` is in `attrs`, like the ref of useAbilities.
export interface MenuPart {
  readonly attrs: ComputedRef<Attrs>;
  readonly listeners: Listeners;
}

const MENU_ITEM = '[role="menuitem"]:not([aria-disabled="true"])';

// The `menu` of a component: the items, the opener, and the list that holds them.
export function useMenu(menu: UiActionList) {
  const open = shallowRef(false);
  let opener: HTMLElement | undefined;
  let list: HTMLElement | undefined;

  const { items: base, shortcuts } = useActionList(menu, () => {
    open.value = false;
  });

  const items = computed<ActionBinding[]>(() => base.value.map((item) => ({
    ...item,
    attrs: mergeAttrs(item.attrs, { role: 'menuitem', tabindex: -1 }),
  })));

  const show = (): void => {
    const focused = asHtml(document.activeElement);

    // Each opening takes the control that has focus now; with none, the trigger's ref stays.
    const outside = focused !== undefined && focused !== document.body && !list?.contains(focused);

    if (outside) {
      opener = focused;
    }

    open.value = true;
  };

  const close = (): void => {
    open.value = false;
  };

  const toggle = (): void => {
    if (open.value) {
      close();
    } else {
      show();
    }
  };

  const trigger = {
    attrs: computed(() => ({
      'aria-haspopup': 'menu',
      'aria-expanded': String(open.value),
      ref: (target: RefTarget): void => {
        opener = asHtml(target) ?? opener;
      },
    }) as const satisfies Attrs),
    listeners: {
      onClick: toggle,
    },
  } as const satisfies MenuPart;

  const focusFirst = (): void => {
    list?.querySelector<HTMLElement>(MENU_ITEM)?.focus();
  };

  const press: Listener = (event) => {
    if (!(event instanceof KeyboardEvent) || list === undefined) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      opener?.focus();

      return;
    }

    const found = [...list.querySelectorAll<HTMLElement>(MENU_ITEM)];
    const active = event.target instanceof HTMLElement
      ? event.target.closest<HTMLElement>(MENU_ITEM)
      : null;
    const next = nextIndex(event.key, active === null
      ? -1
      : found.indexOf(active), found.length);

    if (next === undefined) return;

    event.preventDefault();
    found[next]?.focus();
  };

  const body = {
    attrs: computed(() => ({
      role: 'menu',
      ref: (target: RefTarget): void => {
        list = asHtml(target);
      },
    }) as const satisfies Attrs),
    listeners: {
      onKeydown: press,
    },
  } as const satisfies MenuPart;

  return {
    items,
    shortcuts,
    open,
    show,
    close,
    toggle,
    focusFirst,
    trigger,
    list: body,
  };
}

// The menu of the "menu" action: it opens when an action of that kind runs, with focus on its first item.
// Call it once, in the view that draws the popup.
export function useActionMenu() {
  const request = useMenuRequest();
  const menu = useMenu(request);

  watch(request, async (items) => {
    if (items === undefined) {
      menu.close();

      return;
    }

    menu.show();
    await nextTick();
    menu.focusFirst();
  });

  // At once: an item that is a menu closes this list before its own list is asked for.
  watch(menu.open, (isOpen) => {
    if (!isOpen) {
      request.value = undefined;
    }
  }, { flush: 'sync' });

  return menu;
}

// ---- all four------------------------------------------------------------------------------

// A form (a component with `on.submit`) shares the texts for wrong fields of its last answer with the fields inside it.
const FORM_ERRORS: InjectionKey<ShallowRef<Readonly<Record<string, Text>> | undefined>> = Symbol('rune-form-errors');

export interface AbilityProps extends BaseProps {
  readonly id?: string;
  readonly actions?: readonly UiAction[];
  readonly menu?: readonly UiAction[];
}

const SINGLE_LINE_OFF = new Set(['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'image', 'range', 'color']);

// Enter in a field of one line sends the form. A longText field takes it as a new line.
const isSingleLine = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement && !SINGLE_LINE_OFF.has(target.type);

// What to send for a field: `undefined` leaves it out.
function valueToSend(rule: FieldRule, value: JsonValue): JsonValue | undefined {
  if (rule.type === 'toggle')
    return value === true;

  if (rule.type === 'number' || rule.type === 'range')
    return numberOf(value);

  if (rule.multiple === true) {
    const given = isEmpty(value)
      ? []
      : [value];
    const list = Array.isArray(value)
      ? value
      : given;

    return list.length === 0
      ? undefined
      : list;
  }

  return isEmpty(value)
    ? undefined
    : value;
}

const byPlace = (left: ScopeEntry, right: ScopeEntry): number => {
  const one = left.element();
  const other = right.element();

  if (one === undefined || other === undefined)
    return 0;

  return one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING
    ? -1
    : 1;
};

// Sends a form: every field is checked first, and the action gets the values by field name.
async function submitForm(
  scope: FormScope,
  send: (values: Readonly<Record<string, JsonValue>>) => Promise<RunResult>,
): Promise<RunResult | undefined> {
  if (scope.busy.value)
    return undefined;

  const given = [...scope.entries].filter((entry) =>
    !entry.disabled() && entry.rule()?.name !== undefined);
  const wrong = given.filter((entry) => {
    const rule = entry.rule();

    return rule !== undefined && validateField(rule, entry.value()).length > 0;
  });

  if (wrong.length > 0) {
    for (const entry of wrong) {
      entry.touch();
    }

    wrong.sort(byPlace)[0]?.element()?.focus();

    return undefined;
  }

  const values: Record<string, JsonValue> = {};

  for (const entry of given) {
    const rule = entry.rule();
    const name = rule?.name;
    const sent = rule === undefined
      ? undefined
      : valueToSend(rule, entry.value());

    if (name !== undefined && sent !== undefined) {
      values[name] = sent;
    }
  }

  scope.busy.value = true;

  try {
    return await send(values);
  } finally {
    scope.busy.value = false;
  }
}

export function useAbilities(
  props: MaybeRefOrGetter<AbilityProps>,
  options: InteractionOptions = {},
) {
  const { client, translate, timers } = useRune();
  const read = (): AbilityProps => toValue(props);
  const attached = getCurrentInstance() !== null;
  const inherited = attached
    ? inject(FORM_ERRORS, undefined)
    : undefined;
  const answered = shallowRef<Readonly<Record<string, Text>> | undefined>(undefined);
  const scope: FormScope | undefined = attached && read().on?.submit !== undefined
    ? { entries: new Set(), busy: shallowRef(false) }
    : undefined;

  if (scope !== undefined) {
    provide(FORM_ERRORS, answered);
    provide(FORM_SCOPE, scope);
  }

  const a11y = useA11y(() => read().a11y, { translate, id: () => read().id });
  const field = useField(() => read().field, {
    translate,
    errors: () => answered.value ?? inherited?.value,
    disabled: a11y.disabled,
  });
  const focus = useFocus(() => read().focus);
  const actions = useActions(() => read().actions);
  const menu = useMenu(() => read().menu);

  const interactions = useInteractions(() => read().on, {
    run: async (action, context) =>
      scope !== undefined && context.trigger === 'submit'
        ? submitForm(scope, async (values) =>
            client.run(action, { ...context, values }))
        : client.run(action, context),
    disabled: a11y.disabled,
    onResult: (result, trigger) => {
      // The field errors of the problem details of a failed write (RFC 9457), by the name of the field.
      const errors = fieldErrors(result.problem);
      const given = Object.keys(errors).length > 0
        ? errors
        : undefined;

      if (trigger === 'submit') {
        answered.value = given;
      }

      if (given !== undefined) {
        field.setErrors(given);
      }
    },
  }, { timers, ...options });

  const element: ElementHook = (value) => {
    interactions.element(value);
    focus.element(value);
    field.element(value);
  };

  const attrs = computed(() => mergeAttrs(
    interactions.attrs.value,
    a11y.attrs.value,
    focus.attrs.value,
    field.attrs.value,
    {
      id: read().id,
      ref: element,
      // The form checks its fields with the rules of the server, not with the popups of the browser.
      novalidate: scope === undefined
        ? undefined
        : true,
    },
  ));

  const enter: Listener = (event) => {
    if (!(event instanceof KeyboardEvent) || event.key !== 'Enter' || event.isComposing) return;

    if (event.defaultPrevented || !isSingleLine(event.target)) return;

    event.preventDefault();
    interactions.fire('submit');
  };

  const keys = computed(() => {
    const pairs: Pair[] = [];

    if (scope !== undefined) {
      pairs.push(['onKeydown', enter]);
    }

    if ((read().actions?.length ?? 0) > 0) {
      pairs.push(['onKeydown', actions.shortcuts]);
    }

    if ((read().menu?.length ?? 0) > 0) {
      pairs.push(['onKeydown', menu.shortcuts]);
    }

    return joinPairs(pairs);
  });

  const listeners = computed(() => mergeListeners(
    field.listeners.value,
    interactions.listeners.value,
    focus.listeners.value,
    keys.value,
  ));

  return {
    attrs,
    listeners,
    field,
    actions,
    menu,
    state: {
      disabled: a11y.disabled,
      sentinel: interactions.sentinel,
      busy: scope?.busy ?? shallowRef(false),
    },
  };
}
