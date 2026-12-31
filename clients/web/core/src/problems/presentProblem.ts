import type { ProblemSeverity, RuneError } from './runeError.ts';
import { PROBLEM_CODES } from './runeError.ts';

/** Turns a word key into the user's language. */
export type Words = (key: string) => string;

/** What the user sees of one problem, in their language. */
export interface ProblemPresentation {
  readonly severity: ProblemSeverity;
  readonly title: string;
  readonly suggestion: string;
  readonly detail?: string;
  /** The id support asks for. */
  readonly reference?: string;
}

/** A short note for the toast, the only place a note is built. */
export interface ProblemNote {
  readonly severity: 'warn' | 'info';
  readonly summary: string;
  readonly detail: string;
  readonly life: number;
}

const PAGE_FAILED = 'runeProblem.page.failed';

export function presentProblem(error: RuneError, words: Words) {
  const key = PROBLEM_CODES[error.code].words;

  return {
    severity: error.severity,
    title: words(`${key}.title`),
    suggestion: words(`${key}.suggestion`),
    ...(error.detail === undefined
      ? {}
      : { detail: error.detail }),
    ...(error.traceId === undefined
      ? {}
      : { reference: error.traceId }),
  } as const satisfies ProblemPresentation;
}

/** A page that did not open: full screen with retry; the engine's message is the detail. */
export function presentFailedPage(message: string, words: Words) {
  return {
    severity: 'fatal',
    title: words(`${PAGE_FAILED}.title`),
    suggestion: words(`${PAGE_FAILED}.suggestion`),
    detail: message,
  } as const satisfies ProblemPresentation;
}

/** Warnings and info become a short note; errors and fatal ones show where they failed. */
export function noteOf(presentation: ProblemPresentation, life: number): ProblemNote | undefined {
  if (presentation.severity === 'warning')
    return {
      severity: 'warn',
      summary: presentation.title,
      detail: presentation.suggestion,
      life,
    };

  if (presentation.severity === 'info')
    return {
      severity: 'info',
      summary: presentation.title,
      detail: presentation.suggestion,
      life,
    };

  return undefined;
}
