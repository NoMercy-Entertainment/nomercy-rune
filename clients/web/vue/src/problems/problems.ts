import type {
  LoadState,
  Logger,
  ProblemDetails,
  ProblemSource,
  RealtimeLink,
  Transport,
} from '@nomercy-entertainment/rune';
import { loadReason, readProblem, RuneError } from '@nomercy-entertainment/rune';
import type { ShallowRef } from 'vue';
import { shallowRef } from 'vue';

const NO_ANSWER = 0;
const NETWORK_TYPE = 'urn:nomercy:rune:network';
const REALTIME_TYPE = 'urn:nomercy:rune:realtime';
const SLOT_TYPE = 'urn:nomercy:rune:slot';
/** The name the server and the other clients use for it. */
const UNKNOWN_ICON_KIND = 'unknownIcon';

const isSuccess = (status: number): boolean => status >= 200 && status < 300;

/** Runs a call; a failure is reported as a problem without an answer and thrown on. */
async function reported<T>(
  call: () => Promise<T>,
  type: string,
  report: (details: ProblemDetails) => void,
): Promise<T> {
  try {
    return await call();
  } catch (error) {
    const title = loadReason(error instanceof Error
      ? error
      : undefined);

    report({
      status: NO_ANSWER,
      title,
      type,
      errors: [],
    });

    throw error;
  }
}

export interface RuneProblems {
  readonly latest: Readonly<ShallowRef<RuneError | undefined>>;
  report: (source: ProblemSource, details: ProblemDetails, where: string) => void;
  /** Reports each slot that failed, once, until it loads again. */
  reportSlots: (slots: Readonly<Record<string, LoadState>>) => void;
  /** Reports each block or value of `page` that does not fit the contract, once. It is for the page's maker: the viewer sees no message. */
  reportBlocks: (page: string, wrong: readonly BlockProblem[]) => void;
  /** Reports an icon a view asks for and the app does not have, once per name. */
  reportIcon: (name: string) => void;
  clear: () => void;
}

/** What the engine found wrong in one block: its code, its place on the page and what is wrong. */
export interface BlockProblem {
  readonly kind: string;
  readonly path: string;
  readonly message: string;
}

/** One wrong block as the server takes it. */
export interface BlockReport {
  readonly code: string;
  readonly page: string;
  readonly where: string;
  readonly message: string;
}

/** Tells the server what the app could not draw; its log is where the maker of a page or a plugin looks. */
export type SendBlocks = (found: readonly BlockReport[]) => void;

function blockReport(log: Logger, send: SendBlocks): RuneProblems['reportBlocks'] {
  const reported = new Set<string>();

  return (page, wrong) => {
    const found = wrong
      .map(({ kind, path, message }) => ({
        code: kind,
        page,
        where: path,
        message,
      }))
      .filter((report) => {
        const seen = JSON.stringify(report);
        const isNew = !reported.has(seen);

        reported.add(seen);

        return isNew;
      });

    for (const { message, ...fields } of found) {
      log.warn(`block: ${message}`, fields);
    }

    if (found.length > 0) {
      send(found);
    }
  };
}

/** An icon has no page of its own: the menus ask for icons too. */
function iconReport(reportBlocks: RuneProblems['reportBlocks']): RuneProblems['reportIcon'] {
  return (name) => {
    reportBlocks('', [{
      kind: UNKNOWN_ICON_KIND,
      path: name,
      message: `the app has no icon named ${name}`,
    }]);
  };
}

function slotReport(report: RuneProblems['report']): RuneProblems['reportSlots'] {
  const reported = new Set<string>();

  return (slots) => {
    for (const [link, state] of Object.entries(slots)) {
      if (state.status !== 'failed') {
        reported.delete(link);
        continue;
      }

      if (reported.has(link)) continue;

      reported.add(link);

      report('slot', {
        status: NO_ANSWER,
        title: state.message,
        type: SLOT_TYPE,
        detail: state.detail,
        traceId: state.traceId,
        errors: [],
      }, link);
    }
  };
}

function logProblem(log: Logger, error: RuneError): void {
  const fields = {
    source: error.source,
    code: error.code,
    status: error.status,
    traceId: error.traceId,
    where: error.where,
  };

  if (error.severity === 'error' || error.severity === 'fatal') {
    log.error(`problem: ${error.message}`, fields);
  } else {
    log.warn(`problem: ${error.message}`, fields);
  }
}

/** The one place the failures of the new pages meet: each is logged and kept as the latest for the presenter. */
export function createRuneProblems(log: Logger, send: SendBlocks) {
  const latest = shallowRef<RuneError | undefined>(undefined);
  const reportBlocks = blockReport(log, send);

  const report = (source: ProblemSource, details: ProblemDetails, where: string): void => {
    const error = new RuneError(source, details, where);

    latest.value = error;
    logProblem(log, error);
  };

  return {
    latest,
    report,
    reportBlocks,
    reportIcon: iconReport(reportBlocks),
    reportSlots: slotReport(report),
    clear: () => {
      latest.value = undefined;
    },
  } as const satisfies RuneProblems;
}

/** Runs a load; a failure is reported as a network problem at `where` and thrown on. */
export function reportedLoad<T>(
  call: () => Promise<T>,
  problems: RuneProblems,
  where: string,
): Promise<T> {
  return reported(call, NETWORK_TYPE, (details) =>
    problems.report('network', details, where));
}

/** Reports every failed answer as problem details and every missing answer as a network problem. The log gets no query. */
export function reportingTransport(transport: Transport, problems: RuneProblems): Transport {
  return async (request) => {
    const where = request.url.split('?')[0] ?? '';
    const response = await reportedLoad(() => transport(request), problems, where);

    if (!isSuccess(response.status)) {
      problems.report('http', readProblem(response.json, response.status), where);
    }

    return response;
  };
}

/** The realtime link reports a call that fails and still lets the error reach the engine. */
export function reportingLink(link: RealtimeLink, problems: RuneProblems) {
  return {
    ...link,
    invoke: (method, argument) => reported(
      () => link.invoke(method, argument),
      REALTIME_TYPE,
      (details) => problems.report('realtime', details, method),
    ),
  } as const satisfies RealtimeLink;
}
