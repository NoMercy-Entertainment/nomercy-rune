import type { ProblemDetails } from '../problem.ts';

/** Where a failure of a new page came from. */
export type ProblemSource = 'http' | 'network' | 'realtime' | 'slot';

/** fatal: full screen with retry; error: inline where it failed; warning and info: a short note. */
export type ProblemSeverity = 'fatal' | 'error' | 'warning' | 'info';

/** Every code, its severity and the word keys of its title and suggestion; the one registry. */
export const PROBLEM_CODES = {
  'rune:network/unreachable': { severity: 'warning', words: 'runeProblem.network.unreachable' },
  'rune:realtime/call-failed': { severity: 'info', words: 'runeProblem.realtime.callFailed' },
  'rune:slot/failed': { severity: 'error', words: 'runeProblem.slot.failed' },
  'rune:auth/unauthorized': { severity: 'warning', words: 'runeProblem.auth.unauthorized' },
  'rune:auth/forbidden': { severity: 'warning', words: 'runeProblem.auth.forbidden' },
  'rune:http/not-found': { severity: 'warning', words: 'runeProblem.http.notFound' },
  'rune:http/refused': { severity: 'warning', words: 'runeProblem.http.refused' },
  'rune:server/failed': { severity: 'error', words: 'runeProblem.server.failed' },
} as const satisfies Record<string, { severity: ProblemSeverity; words: string }>;

export type ProblemCode = keyof typeof PROBLEM_CODES;

const SERVER_ERROR = 500;
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
const NOT_FOUND = 404;

function httpCode(status: number): ProblemCode {
  if (status >= SERVER_ERROR)
    return 'rune:server/failed';

  if (status === UNAUTHORIZED)
    return 'rune:auth/unauthorized';

  if (status === FORBIDDEN)
    return 'rune:auth/forbidden';

  if (status === NOT_FOUND)
    return 'rune:http/not-found';

  return 'rune:http/refused';
}

function codeOf(source: ProblemSource, status: number): ProblemCode {
  if (source === 'network')
    return 'rune:network/unreachable';

  if (source === 'realtime')
    return 'rune:realtime/call-failed';

  if (source === 'slot')
    return 'rune:slot/failed';

  return httpCode(status);
}

/** One failure of a new page as a typed error: the engine's problem details plus its code and severity. */
export class RuneError extends Error {
  readonly code: ProblemCode;
  readonly severity: ProblemSeverity;
  readonly source: ProblemSource;
  readonly status: number;
  readonly detail: string | undefined;
  readonly traceId: string | undefined;
  readonly where: string;

  constructor(source: ProblemSource, details: ProblemDetails, where: string) {
    super(details.title);
    this.name = 'RuneError';
    this.code = codeOf(source, details.status);
    this.severity = PROBLEM_CODES[this.code].severity;
    this.source = source;
    this.status = details.status;
    this.detail = details.detail;
    this.traceId = details.traceId;
    this.where = where;
  }
}

export function runeErrorOf(
  source: ProblemSource,
  details: ProblemDetails,
  where: string,
): RuneError {
  return new RuneError(source, details, where);
}
