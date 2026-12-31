import type { LogEntry } from './logger.ts';
import { formatLogLine } from './logger.ts';

/** The browser console as a sink; the logger has already applied the threshold and hidden the secrets. */
export const consoleSink = (entry: LogEntry) => {
  const line = formatLogLine(entry);

  if (entry.level === 'error') {
    console.error(line);
  } else if (entry.level === 'warn') {
    console.warn(line);
  } else if (entry.level === 'info') {
    console.info(line);
  } else {
    console.debug(line);
  }
};
