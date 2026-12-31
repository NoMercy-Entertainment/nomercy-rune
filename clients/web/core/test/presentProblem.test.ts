import { describe, expect, it } from 'vitest';

import { noteOf, presentFailedPage, presentProblem, runeErrorOf } from '../src/index.ts';

const words = (key: string): string => `<${key}>`;

describe('the one presenter of problems', () => {
  it('gives a server failure its title, suggestion and support reference in the user\'s words', () => {
    const error = runeErrorOf('http', {
      status: 503,
      title: 'Busy',
      type: 'about:blank',
      detail: 'queue full',
      traceId: 't-1',
      errors: [],
    }, '/pages/home');

    expect(presentProblem(error, words)).toEqual({
      severity: 'error',
      title: '<runeProblem.server.failed.title>',
      suggestion: '<runeProblem.server.failed.suggestion>',
      detail: 'queue full',
      reference: 't-1',
    });
  });

  it('makes a short note only for warnings and info, with the life from the setting', () => {
    const network = presentProblem(runeErrorOf('network', {
      status: 0,
      title: 'Failed to fetch',
      type: 'urn:nomercy:rune:network',
      errors: [],
    }, '/pages/home'), words);
    const server = presentProblem(runeErrorOf('http', {
      status: 500,
      title: 'x',
      type: 'about:blank',
      errors: [],
    }, '/x'), words);

    expect(noteOf(network, 4000)).toEqual({
      severity: 'warn',
      summary: '<runeProblem.network.unreachable.title>',
      detail: '<runeProblem.network.unreachable.suggestion>',
      life: 4000,
    });

    expect(noteOf(server, 4000)).toBeUndefined();
  });

  it('shows a page that did not open as fatal, with the engine\'s message as the detail', () => {
    expect(presentFailedPage('the server answered 502', words)).toEqual({
      severity: 'fatal',
      title: '<runeProblem.page.failed.title>',
      suggestion: '<runeProblem.page.failed.suggestion>',
      detail: 'the server answered 502',
    });
  });
});
