import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateField } from '../src/index.ts';
import {
  emptyNameAnswer,
  mountPage,
  named,
  pageOf,
  slots,
  unmountAll,
  withProps,
  type Page,
} from './support.ts';

const GROUP = '/abilities/fields#TestGroup';
const NAME_INPUT = '/abilities/fields#TestGroup/TestInput';

afterEach(unmountAll);

const mountFields = async (): Promise<Page> => mountPage(pageOf(slots.fields));

const outputOf = (name: string): HTMLOutputElement => {
  const found = named(name).parentElement?.querySelector('output');

  if (found === null || found === undefined)
    throw new Error(`no output for ${name}`);

  return found;
};

const errorsOf = (name: string): string => outputOf(name).dataset.errors ?? '';
const valueOf = (name: string): string => outputOf(name).dataset.value ?? '';

const fillAndLeave = async (name: string, text: string): Promise<void> => {
  await userEvent.fill(named(name), text);
  await userEvent.tab();
};

// The kind of element the view draws for a field type, as the binding says it.
function expectKind(name: string, tag: string, type: string | null): void {
  const control = named(name);

  expect(control.tagName.toLowerCase()).toBe(tag);
  expect(control.getAttribute('type')).toBe(type);
}

describe('the value of a component', () => {
  it('field.name: the name of the value is on the element', async () => {
    await mountFields();

    expect(named('name').id).toBe(NAME_INPUT);
  });

  it('field.value: the value starts as the answer says and follows what the user types', async () => {
    await mountFields();

    expect(valueOf('name')).toBe('"Road"');
    expect(valueOf('count')).toBe('3');
    expect(valueOf('enabled')).toBe('true');
    expect(valueOf('pick')).toBe('["a"]');

    await userEvent.fill(named('name'), 'Roadster');

    expect(valueOf('name')).toBe('"Roadster"');

    await userEvent.fill(named('count'), '7');

    expect(valueOf('count')).toBe('7');
  });

  it('field.required: the attribute is set and an empty value is an error', async () => {
    await mountFields();

    expect(named('name').hasAttribute('required')).toBe(true);
    expect(errorsOf('name')).toBe('');

    await fillAndLeave('name', '');

    expect(errorsOf('name')).toContain('required');
    expect(named('name').getAttribute('aria-invalid')).toBe('true');
  });

  it('field.min: the attribute is set and a smaller number is an error', async () => {
    await mountFields();

    expect(named('count').getAttribute('min')).toBe('1');

    await fillAndLeave('count', '0');

    expect(errorsOf('count')).toBe('min');

    await fillAndLeave('count', '5');

    expect(errorsOf('count')).toBe('');
  });

  it('field.max: the attribute is set and a larger number is an error', async () => {
    await mountFields();

    expect(named('count').getAttribute('max')).toBe('10');

    await fillAndLeave('count', '11');

    expect(errorsOf('count')).toBe('max');
  });

  it('field.minDate: the attribute min is set and an earlier day, time or dateTime is an error', async () => {
    await mountFields();

    expect(named('day').getAttribute('min')).toBe('2026-01-01');
    expect(named('time').getAttribute('min')).toBe('08:00');

    await fillAndLeave('day', '2025-12-31');

    expect(errorsOf('day')).toBe('minDate');

    await fillAndLeave('day', '2026-02-01');

    expect(errorsOf('day')).toBe('');
    expect(validateField({ name: 'time', minDate: '08:00' }, '07:59')).toEqual(['minDate']);
    expect(validateField({ name: 'at', minDate: '2026-01-15T09:30' }, '2026-01-15T09:30:00')).toEqual([]);
    expect(validateField({ name: 'at', minDate: '2026-01-15T09:30:00' }, '2026-01-15T09:29')).toEqual(['minDate']);
  });

  it('field.maxDate: the attribute max is set and a later day, time or dateTime is an error', async () => {
    await mountFields();

    expect(named('day').getAttribute('max')).toBe('2026-12-31');
    expect(named('time').getAttribute('max')).toBe('18:00');

    await fillAndLeave('day', '2027-01-01');

    expect(errorsOf('day')).toBe('maxDate');
    expect(validateField({ name: 'time', maxDate: '18:00' }, '18:01')).toEqual(['maxDate']);
    expect(validateField({ name: 'time', maxDate: '18:00' }, '18:00')).toEqual([]);
  });

  it('field.minLength: the attribute is set and a shorter text is an error', async () => {
    await mountFields();

    expect(named('name').getAttribute('minlength')).toBe('2');

    await fillAndLeave('name', 'a');

    expect(errorsOf('name')).toBe('minLength');
  });

  it('field.maxLength: the attribute is set and a longer text is an error', async () => {
    await mountFields();

    expect(named('name').getAttribute('maxlength')).toBe('20');

    // The browser stops the user at the limit: the rule is for a value that comes from elsewhere.
    expect(validateField({ name: 'name', maxLength: 20 }, 'a'.repeat(21))).toEqual(['maxLength']);
    expect(validateField({ name: 'name', maxLength: 20 }, 'a'.repeat(20))).toEqual([]);
  });

  it('field.pattern: the attribute is set and text that does not fit is an error', async () => {
    await mountFields();

    expect(named('name').getAttribute('pattern')).toBe('^[A-Za-z ]+$');

    await fillAndLeave('name', 'Road 9');

    expect(errorsOf('name')).toBe('pattern');

    await fillAndLeave('name', 'Road');

    expect(errorsOf('name')).toBe('');
  });

  it('field.step: the attribute is set and a number between the steps is an error', async () => {
    await mountFields();

    expect(named('count').getAttribute('step')).toBe('0.5');

    await fillAndLeave('count', '3.3');

    expect(errorsOf('count')).toBe('step');

    await fillAndLeave('count', '3.5');

    expect(errorsOf('count')).toBe('');
  });

  it('field.multiple: a choice with the flag takes more than one value', async () => {
    await mountFields();

    const select = named('pick');

    expect(select.hasAttribute('multiple')).toBe(true);

    await userEvent.selectOptions(select, ['a', 'b']);

    expect(valueOf('pick')).toBe('["a","b"]');
  });

  it('field.readOnly: the value is shown and cannot be changed', async () => {
    await mountFields();

    expect(named('created').hasAttribute('readonly')).toBe(true);
    expect(named('name').hasAttribute('readonly')).toBe(false);
  });

  it('field.placeholder: the hint is on the element', async () => {
    await mountFields();

    expect(named('name').getAttribute('placeholder')).toBe('Name of the road');
  });

  it('field.options: the options are given with their words and their disabled flag', async () => {
    await mountFields();

    const options = Array.from(named('pick').querySelectorAll('option'));

    expect(options.map((option) => option.textContent)).toEqual([
      'First choice',
      'Second choice',
      'Third choice',
    ]);

    expect(options.map((option) => option.disabled)).toEqual([false, false, true]);
  });

  it('field.accept: the kinds of file are on the element', async () => {
    await mountFields();

    expect(named('upload').getAttribute('accept')).toBe('image/*');
  });

  it('field.type: a type of the app that the layer does not know is one line of text', async () => {
    const field = {
      name: 'name',
      type: 'custom',
      value: 'x',
    };

    const answer = withProps(slots.fields, NAME_INPUT, { field });

    await mountPage(pageOf(answer));

    expectKind('name', 'input', 'text');
  });

  it('field.type.text: one line of text is an input of type text', async () => {
    await mountFields();
    expectKind('name', 'input', 'text');
  });

  it('field.type.number: a number is an input of type number', async () => {
    await mountFields();
    expectKind('count', 'input', 'number');
  });

  it('field.type.date: a day is an input of type date', async () => {
    await mountFields();
    expectKind('day', 'input', 'date');
  });

  it('field.type.time: a time is an input of type time', async () => {
    await mountFields();
    expectKind('time', 'input', 'time');
  });

  it('field.type.dateTime: a day and a time is an input of type datetime-local', async () => {
    await mountFields();
    expectKind('created', 'input', 'datetime-local');
  });

  it('field.type.color: a color is an input of type color', async () => {
    await mountFields();
    expectKind('color', 'input', 'color');
  });

  it('field.type.email: an address is an input of type email', async () => {
    await mountFields();
    expectKind('email', 'input', 'email');
  });

  it('field.type.url: a web address is an input of type url', async () => {
    await mountFields();
    expectKind('website', 'input', 'url');
  });

  it('field.type.password: a secret is an input of type password', async () => {
    await mountFields();
    expectKind('secret', 'input', 'password');
  });

  it('field.type.search: words to look for are an input of type search', async () => {
    await mountFields();
    expectKind('find', 'input', 'search');
  });

  it('field.type.phone: a phone number is an input of type tel', async () => {
    await mountFields();
    expectKind('phone', 'input', 'tel');
  });

  it('field.type.toggle: on or off is an input of type checkbox', async () => {
    await mountFields();
    expectKind('enabled', 'input', 'checkbox');
    expect(named('enabled').getAttribute('role')).toBe('checkbox');
  });

  it('field.type.choice: a choice is a select', async () => {
    await mountFields();
    expectKind('pick', 'select', null);
  });

  it('field.type.file: a file is an input of type file', async () => {
    await mountFields();
    expectKind('upload', 'input', 'file');
  });

  it('field.type.range: a number on a scale is an input of type range', async () => {
    await mountFields();
    expectKind('volume', 'input', 'range');
  });

  it('field.type.longText: text of more lines is a textarea', async () => {
    await mountFields();
    expectKind('notes', 'textarea', null);
  });

  it('trigger.change: a changed value runs the action', async () => {
    const page = await mountFields();

    await fillAndLeave('name', 'Lane');

    expect(page.triggers).toContain('change');
  });

  it('trigger.submit: sending the form runs the action', async () => {
    const page = await mountFields();

    document.querySelector('form')?.requestSubmit();

    await vi.waitFor(() => {
      expect(page.triggers).toContain('submit');
    });
  });

  it('errors: a text for a wrong field is put on the field of that name', async () => {
    const send = {
      kind: 'request',
      target: '/music/playlists',
      method: 'POST',
    };
    const answer = withProps(slots.fields, GROUP, { on: { submit: send } });
    const page = await mountPage(pageOf(answer), {
      'POST /music/playlists': { status: 422, json: emptyNameAnswer },
    });

    document.querySelector('form')?.requestSubmit();

    await vi.waitFor(() => {
      expect(errorsOf('name')).toContain('server');
    });

    // A problem's detail is plain text in the user's language (RFC 9457): it is shown, not translated.
    expect(outputOf('name').textContent).toBe('Give the playlist a name');
    expect(named('name').getAttribute('aria-invalid')).toBe('true');
    expect(errorsOf('count')).toBe('');
    expect(page.requests).toContainEqual({ method: 'POST', url: '/music/playlists' });
  });
});
