import { consoleSink } from './consoleSink.ts';
import type { LogLevel } from './logger.ts';
import { createLogHub } from './logger.ts';

const DEFAULT_LEVEL: LogLevel = 'info';
const NO_DEVICE = 'unknown';
const JOINER = ' ';

/** Where the app logger reads its level and device from; the foundation fills it in once the settings exist. */
export interface AppLogContext {
  readonly threshold: () => LogLevel;
  readonly deviceId: () => string;
}

/** Console-shaped: a message, then up to three values. Generic, so a caught error fits as it is. */
export type AppLogWriter = <Message, First, Second, Third>(
  message: Message,
  first?: First,
  second?: Second,
  third?: Third,
) => void;

export interface AppLogger {
  readonly debug: AppLogWriter;
  readonly info: AppLogWriter;
  readonly warn: AppLogWriter;
  readonly error: AppLogWriter;
}

let context: AppLogContext = { threshold: () => DEFAULT_LEVEL, deviceId: () => NO_DEVICE };

/** Points the app logger at the user's log level and this device's id. */
export function configureAppLog(next: AppLogContext): void {
  context = next;
}

/** The text of one value: an error with its stack, an object as JSON, anything else as it prints. */
export function describeLogValue<Value>(value: Value): string {
  if (typeof value === 'string')
    return value;

  if (value instanceof Error)
    return value.stack || `${value.name}: ${value.message}`;

  if (typeof value !== 'object' || value === null)
    return String(value);

  try {
    return JSON.stringify(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

const hub = createLogHub({
  sinks: [consoleSink],
  threshold: () => context.threshold(),
  deviceId: () => context.deviceId(),
  now: () => Date.now(),
});

/** The one app logger: console-shaped calls that still pass the level, secret hiding and sinks. */
export function appLogger(tag: string): AppLogger {
  const log = hub.logger(tag);
  const line = <Value>(values: readonly Value[]): string =>
    values.map((value) => describeLogValue(value)).join(JOINER);

  return {
    debug: (message, ...detail) => log.debug(line([message, ...detail])),
    info: (message, ...detail) => log.info(line([message, ...detail])),
    warn: (message, ...detail) => log.warn(line([message, ...detail])),
    error: (message, ...detail) => log.error(line([message, ...detail])),
  } as const satisfies AppLogger;
}
