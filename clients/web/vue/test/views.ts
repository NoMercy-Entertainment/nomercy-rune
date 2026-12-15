import type { BaseProps, Text } from '@nomercy-entertainment/rune';
import { defineComponent, h, type VNode } from 'vue';
import { useAbilities, useActionMenu, useRune, type ActionBinding } from '../src/index.ts';

// Plain views with no look: unstyled elements, one view for each kind of test component.
// Every interaction, aria attribute, focus rule and field rule comes from useAbilities.

const OPTIONS = { longPressMs: 40, swipeThreshold: 50 } as const;

interface TileProps extends BaseProps {
  readonly id?: string;
  readonly title?: Text;
}

export const TestTile = defineComponent((props: { props: TileProps }) => {
  const { translate } = useRune();
  const { attrs, listeners, actions, menu } = useAbilities(() => props.props, OPTIONS);
  const actionMenu = useActionMenu();

  const button = (item: ActionBinding): VNode =>
    h('button', {
      ...item.attrs,
      ...item.listeners,
      'data-id': item.id,
    }, item.title);

  return () => {
    const nodes: (VNode | string)[] = [
      props.props.title === undefined
        ? ''
        : translate(props.props.title),
      ...actions.items.value.map(button),
    ];

    if (menu.items.value.length > 0) {
      nodes.push(h('button', {
        ...menu.trigger.attrs.value,
        ...menu.trigger.listeners,
        'data-menu': '',
      }, 'Menu'));

      if (menu.open.value) {
        const part = { ...menu.list.attrs.value, ...menu.list.listeners };

        const buttons = menu.items.value.map(button);

        nodes.push(h('div', part, buttons));
      }
    }

    if (actionMenu.open.value) {
      const part = {
        ...actionMenu.list.attrs.value,
        ...actionMenu.list.listeners,
        'data-action-menu': '',
      };

      const buttons = actionMenu.items.value.map(button);

      nodes.push(h('div', part, buttons));
    }

    return h('div', { ...attrs.value, ...listeners.value }, nodes);
  };
}, { props: ['props'] });

export const TestGroup = defineComponent((props: { props: TileProps }, { slots }) => {
  const { attrs, listeners, state } = useAbilities(() => props.props, OPTIONS);

  return () => {
    const nodes: VNode[] = [...slots.items?.() ?? []];
    const busy = state.busy.value
      ? ''
      : undefined;

    if (props.props.on?.nearEnd !== undefined) {
      nodes.push(h('div', { 'data-spacer': '', style: 'height: 3000px' }));
      nodes.push(h('div', { 'data-sentinel': '', ref: state.sentinel }));
    }

    return h('form', {
      ...attrs.value,
      ...listeners.value,
      'data-busy': busy,
    }, nodes);
  };
}, { props: ['props'] });

export const TestInput = defineComponent((props: { props: TileProps }) => {
  const { translate } = useRune();
  const { attrs, listeners, field } = useAbilities(() => props.props, OPTIONS);

  return () => {
    const { semantics } = field;
    const value = field.value.value;
    const control = { ...attrs.value, ...listeners.value };
    const chosen = Array.isArray(value)
      ? value
      : [value];

    const options = field.options.value.map((option) => h('option', {
      value: option.value,
      selected: chosen.includes(option.value),
      disabled: option.disabled,
    }, option.label));
    const { element, inputType } = semantics.value;
    const bound = inputType === 'checkbox'
      ? { ...control, checked: value === true }
      : { ...control, value };

    // The kit picks the element: the binding only says which kind it is.
    const drawn = element === 'select'
      ? h('select', control, options)
      : h(element, inputType === 'file'
          ? control
          : bound);
    const errors = field.errors.value;

    const title = props.props.title === undefined
      ? ''
      : translate(props.props.title);

    const output = h('output', {
      'data-errors': errors.map((error) => error.rule).join(','),
      'data-value': JSON.stringify(value),
    }, errors.map((error) => error.message ?? '').join(''));

    return h('div', [h('span', title), drawn, output]);
  };
}, { props: ['props'] });
