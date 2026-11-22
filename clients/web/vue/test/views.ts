import type { BaseProps, Text } from '@nomercy-entertainment/rune';
import { defineComponent, h, type VNode } from 'vue';
import { useAbilities, useRune } from '../src/index.ts';

// Plain views with no look: unstyled elements, one view for each kind of test component.
// Every interaction, aria attribute, focus rule and field rule comes from useAbilities.

const OPTIONS = { longPressMs: 40, swipeThreshold: 50 } as const;

interface TileProps extends BaseProps {
  readonly id?: string;
  readonly title?: Text;
}

interface InputProps extends TileProps {}

export const TestTile = defineComponent((props: { props: TileProps }) => {
  const { translate } = useRune();
  const { attrs, listeners } = useAbilities(() => props.props, OPTIONS);

  return () => h('div', { ...attrs.value, ...listeners.value }, [
    props.props.title === undefined
      ? ''
      : translate(props.props.title),
  ]);
}, { props: ['props'] });

export const TestGroup = defineComponent((props: { props: TileProps }, { slots }) => {
  const { attrs, listeners, state } = useAbilities(() => props.props, OPTIONS);

  return () => {
    const nodes: VNode[] = [...slots.items?.() ?? []];

    if (props.props.on?.nearEnd !== undefined) {
      nodes.push(h('div', { 'data-spacer': '', 'style': 'height: 3000px' }));
      nodes.push(h('div', { 'data-sentinel': '', 'ref': state.sentinel }));
    }

    return h('form', { ...attrs.value, ...listeners.value }, nodes);
  };
}, { props: ['props'] });

export const TestInput = defineComponent((props: { props: InputProps }) => {
  const { translate } = useRune();
  const { attrs, listeners, field } = useAbilities(() => props.props, OPTIONS);

  return () => {
    const { semantics } = field;
    const value = field.value.value;
    const control = { ...attrs.value, ...listeners.value };
    const chosen = Array.isArray(value)
      ? value
      : [value];

    const element = semantics.value.element === 'select'
      ? h('select', control, field.options.value.map((option) => h('option', {
          value: option.value,
          selected: chosen.includes(option.value),
          disabled: option.disabled,
        }, option.label)))
      : semantics.value.element === 'textarea'
        ? h('textarea', { ...control, value })
        : h('input', semantics.value.inputType === 'checkbox'
            ? { ...control, checked: value === true }
            : semantics.value.inputType === 'file'
              ? control
              : { ...control, value });

    return h('div', [
      h('span', props.props.title === undefined
        ? ''
        : translate(props.props.title)),
      element,
      h('output', {
        'data-errors': field.errors.value.map((error) => error.rule).join(','),
        'data-value': JSON.stringify(value),
      }, field.errors.value.map((error) => error.message ?? '').join('')),
    ]);
  };
}, { props: ['props'] });
