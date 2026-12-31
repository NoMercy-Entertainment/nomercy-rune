import { afterEach, describe, expect, it, vi } from 'vitest';

import { appLogger, configureAppLog, describeLogValue } from '../src/index.ts';

afterEach(() => {
  vi.restoreAllMocks();
  configureAppLog({ threshold: () => 'info', deviceId: () => 'unknown' });
});

describe('appLogger', () => {
  it('writes an error line with the tag, the error and the device', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    appLogger('socket').error('Failed:', new Error('boom'));

    expect(spy).toHaveBeenCalledWith(expect.stringMatching(/^\[socket\] Failed: Error: boom\n\s+at .* device=unknown$/s));
  });

  it('keeps the stack of a caught error in the line', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const caught = new Error('boom');

    caught.stack = 'Error: boom\n    at probe (probe.ts:1:1)';

    appLogger('socket').error(caught);

    expect(spy).toHaveBeenCalledWith('[socket] Error: boom\n    at probe (probe.ts:1:1) device=unknown');
  });

  it('hides a bearer token in the message', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    appLogger('auth').warn('sent Bearer abc.def');

    expect(String(spy.mock.calls[0]?.[0])).not.toContain('abc.def');
  });

  it('drops a line below the threshold', () => {
    const spy = vi.spyOn(console, 'info').mockImplementation(() => undefined);

    configureAppLog({ threshold: () => 'error', deviceId: () => 'tv' });

    appLogger('x').info('quiet');

    expect(spy).not.toHaveBeenCalled();
  });

  it('works as a promise catch handler without losing its level', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { error } = appLogger('q');

    error(new Error('late'));

    expect(spy).toHaveBeenCalledOnce();
  });
});

describe('describeLogValue', () => {
  it('prints objects as JSON and survives a cycle', () => {
    const loop: Record<string, unknown> = {};

    loop.self = loop;

    expect(describeLogValue({ a: 1 })).toBe('{"a":1}');
    expect(describeLogValue(loop)).toBe('[object Object]');
    expect(describeLogValue(undefined)).toBe('undefined');
  });
});
