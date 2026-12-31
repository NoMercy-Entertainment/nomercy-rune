export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'off';

const LEVELS = ['debug', 'info', 'warn', 'error', 'off'] as const satisfies readonly LogLevel[];

/** One log line with everything a reader needs: what, where, how bad, on which device, when. */
export interface LogEntry {
  readonly level: LogLevel;
  readonly tag: string;
  readonly message: string;
  readonly fields: Readonly<Record<string, string>>;
  readonly deviceId: string;
  readonly at: number;
}

/** Where entries go: the console today, a server uplink the day one exists. */
export type LogSink = (entry: LogEntry) => void;

export type LogValue = string | number | boolean | null | undefined;

export type LogFields = Readonly<Record<string, LogValue>>;

export interface Logger {
  debug: (message: string, fields?: LogFields) => void;
  info: (message: string, fields?: LogFields) => void;
  warn: (message: string, fields?: LogFields) => void;
  error: (message: string, fields?: LogFields) => void;
}

export interface LogHubOptions {
  readonly sinks: readonly LogSink[];
  readonly threshold: () => LogLevel;
  readonly deviceId: () => string;
  readonly now: () => number;
}

const SECRET_FIELD = /token|authorization|password|secret|cookie|apikey/i;
const BEARER = /Bearer\s+\S+/g;
const HIDDEN = '***';

/** The level a setting names; a name nobody knows is info. */
export function parseLogLevel(name: string): LogLevel {
  const lower = name.toLowerCase();

  return LEVELS.find((level) => level === lower) ?? 'info';
}

const rank = (level: LogLevel): number => LEVELS.indexOf(level);

function shownValue(name: string, value: LogValue): string {
  if (SECRET_FIELD.test(name))
    return HIDDEN;

  return String(value);
}

function safeFields(fields: LogFields): Record<string, string> {
  const pairs = Object.entries(fields).map(([name, value]) => [name, shownValue(name, value)]);

  return Object.fromEntries(pairs);
}

/** Hands every entry that reaches the threshold to every sink; a secret field and a bearer token never get that far. */
export function createLogHub(options: LogHubOptions) {
  const emit = (level: LogLevel, tag: string, message: string, fields: LogFields): void => {
    const limit = options.threshold();

    if (limit === 'off' || rank(level) < rank(limit)) return;

    const entry = {
      level,
      tag,
      message: message.replace(BEARER, `Bearer ${HIDDEN}`),
      fields: safeFields(fields),
      deviceId: options.deviceId(),
      at: options.now(),
    } as const satisfies LogEntry;

    for (const sink of options.sinks) {
      sink(entry);
    }
  };

  return {
    logger: (tag: string) => ({
      debug: (message, fields = {}) => emit('debug', tag, message, fields),
      info: (message, fields = {}) => emit('info', tag, message, fields),
      warn: (message, fields = {}) => emit('warn', tag, message, fields),
      error: (message, fields = {}) => emit('error', tag, message, fields),
    }) as const satisfies Logger,
  };
}

/** The text of one entry for a line-based sink: the tag, the message, its fields, the device. */
export function formatLogLine(entry: LogEntry): string {
  const fields = Object.entries(entry.fields).map(([name, value]) => `${name}=${value}`);

  return [`[${entry.tag}]`, entry.message, ...fields, `device=${entry.deviceId}`].join(' ');
}
