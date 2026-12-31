import { describe, expect, it } from 'vitest';

import type { LogEntry, LogLevel } from '../src/index.ts';
import { createLogHub, formatLogLine, parseLogLevel } from '../src/index.ts';

function hubAt(level: LogLevel) {
  const entries: LogEntry[] = [];
  const hub = createLogHub({
    sinks: [(entry) => entries.push(entry)],
    threshold: () => level,
    deviceId: () => 'device-1',
    now: () => 1000,
  });

  return { entries, log: hub.logger('rune') };
}

describe('the one logger of the new pages', () => {
  it('drops entries below the threshold and writes the rest with tag, device and time', () => {
    const { entries, log } = hubAt('warn');

    log.info('quiet');
    log.warn('loud', { status: 503 });

    expect(entries).toEqual([{
      level: 'warn',
      tag: 'rune',
      message: 'loud',
      fields: { status: '503' },
      deviceId: 'device-1',
      at: 1000,
    }]);
  });

  it('writes nothing at off', () => {
    const { entries, log } = hubAt('off');

    log.error('gone');

    expect(entries).toEqual([]);
  });

  it('hides secret fields and bearer tokens', () => {
    const { entries, log } = hubAt('debug');

    log.info('sent Bearer abc.def.ghi', {
      accessToken: 'abc',
      authorization: 'x',
      where: '/pages/home',
    });

    expect(entries[0]?.message).toBe('sent Bearer ***');

    expect(entries[0]?.fields).toEqual({
      accessToken: '***',
      authorization: '***',
      where: '/pages/home',
    });
  });

  it('reads a level name, and an unknown name as info', () => {
    expect(parseLogLevel('ERROR')).toBe('error');
    expect(parseLogLevel('loud')).toBe('info');
  });

  it('formats one line with fields and device', () => {
    const { entries, log } = hubAt('debug');

    log.debug('opened', { link: '/pages/home' });

    const [entry] = entries;

    expect(entry && formatLogLine(entry)).toBe('[rune] opened link=/pages/home device=device-1');
  });
});
