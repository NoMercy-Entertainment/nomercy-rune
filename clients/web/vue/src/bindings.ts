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
} from '@nomercy-entertainment/rune';
import {
  computed,
  getCurrentInstance,
  inject,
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
import { useRune, type Translate } from './plugin.ts';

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
  readonly run: (action: ActionData, context: ActionContext) => Promise<RunResult>;
  readonly disabled?: MaybeRefOrGetter<boolean>;
  readonly onResult?: (result: RunResult, trigger: string) => void;
}

export interface InteractionOptions {
  // How long a pointer is held for `longPress`.
  readonly longPressMs?: number;
  // How far a pointer travels for `swipe:<direction>`, in pixels.
  readonly swipeThreshold?: number;
}

export interface Interactions {
  readonly listeners: ComputedRef<Listeners>;
  readonly attrs: ComputedRef<Attrs>;
  // The ref of the root element: `visible` and the timers need it.
  readonly element: ElementHook;
  // The ref of the element at the end of a list: `nearEnd` runs when it scrolls near.
  readonly sentinel: ElementHook;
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
  const { longPressMs = 500, swipeThreshold = 50 } = options;
  const map = computed(() => toValue(on) ?? {});
  const names = computed(() => Object.keys(map.value));
  const has = (trigger: string): boolean => map.value[trigger] !== undefined;
  const blocked = (): boolean => toValue(actions.disabled) === true;

  const fire = (trigger: string): void => {
    const action = map.value[trigger];

    if (action === undefined || blocked()) return;

    void actions.run(action, { trigger }).then((result) => {
      actions.onResult?.(result, trigger);
    });
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: { readonly x: number; readonly y: number } | undefined;
  let longFired = false;

  const stopTimer = (): void => {
    clearTimeout(timer);
    timer = undefined;
  };

  const down: Listener = (event) => {
    if (!(event instanceof PointerEvent)) return;

    start = { x: event.clientX, y: event.clientY };
    longFired = false;
    stopTimer();

    if (has('longPress') && !blocked()) {
      timer = setTimeout(() => {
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
}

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

  return {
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

// ---- all four ------------------------------------------------------------------------------

// A form (a component with `on.submit`) shares the texts for wrong fields of its last answer with the fields inside it.
const FORM_ERRORS: InjectionKey<ShallowRef<Readonly<Record<string, Text>> | undefined>> = Symbol('rune-form-errors');

export interface AbilityProps extends BaseProps {
  readonly id?: string;
}

export function useAbilities(
  props: MaybeRefOrGetter<AbilityProps>,
  options: InteractionOptions = {},
) {
  const { client, translate } = useRune();
  const read = (): AbilityProps => toValue(props);
  const attached = getCurrentInstance() !== null;
  const inherited = attached
    ? inject(FORM_ERRORS, undefined)
    : undefined;
  const answered = shallowRef<Readonly<Record<string, Text>> | undefined>(undefined);

  if (attached && read().on?.submit !== undefined) {
    provide(FORM_ERRORS, answered);
  }

  const a11y = useA11y(() => read().a11y, { translate, id: () => read().id });
  const field = useField(() => read().field, {
    translate,
    errors: () => answered.value ?? inherited?.value,
  });
  const focus = useFocus(() => read().focus);

  const interactions = useInteractions(() => read().on, {
    run: async (action, context) => client.run(action, context),
    disabled: a11y.disabled,
    onResult: (result, trigger) => {
      if (trigger === 'submit') {
        answered.value = result.errors;
      }

      if (result.errors !== undefined) {
        field.setErrors(result.errors);
      }
    },
  }, options);

  const element: ElementHook = (value) => {
    interactions.element(value);
    focus.element(value);
  };

  const attrs = computed(() => mergeAttrs(
    interactions.attrs.value,
    a11y.attrs.value,
    focus.attrs.value,
    field.attrs.value,
    {
      id: read().id,
      ref: element,
    },
  ));

  const listeners = computed(() => mergeListeners(
    field.listeners.value,
    interactions.listeners.value,
    focus.listeners.value,
  ));

  return {
    attrs,
    listeners,
    field,
    state: { disabled: a11y.disabled, sentinel: interactions.sentinel },
  };
}
