import { normalizeLighthouseResult } from './normalize.js';
import { defaultLighthouseRunner, getFreePort } from './node.js';
import type {
  LighthouseBrowserHandle,
  LighthouseCollector,
  LighthouseCollectorConfig,
  LighthouseOutcome,
  LighthouseRunInput,
} from './types.js';

const DEFAULT_TIMEOUT_MS = 120_000;

function isAborted(signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true;
}

function sanitize(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/https?:\/\/[^\s"'<>]+/g, (url) => url.split('?')[0] ?? url).slice(0, 300);
}

/** Rejects when the timeout elapses or the signal aborts; the late result is ignored. */
function raceWithLimits<T>(work: Promise<T>, timeoutMs: number, signal: AbortSignal | undefined): Promise<T> {
  work.catch(() => undefined);
  return new Promise<T>((resolve, reject) => {
    // An abort that happened before this point never fires the listener below, so check first.
    if (isAborted(signal)) {
      reject(new Error('Lighthouse run was cancelled.'));
      return;
    }
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Lighthouse run timed out after ${timeoutMs} ms.`));
    }, timeoutMs);
    const onAbort = (): void => {
      cleanup();
      reject(new Error('Lighthouse run was cancelled.'));
    };
    const cleanup = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    work.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (error: unknown) => {
        cleanup();
        reject(error);
      },
    );
  });
}

function outcome(
  input: LighthouseRunInput,
  status: LighthouseOutcome['status'],
  extra: Partial<Pick<LighthouseOutcome, 'error' | 'report' | 'metrics'>> = {},
): LighthouseOutcome {
  return {
    url: input.url,
    formFactor: input.formFactor,
    status,
    ...(extra.error !== undefined ? { error: extra.error } : {}),
    report: extra.report ?? null,
    metrics: extra.metrics ?? null,
    labOnly: true,
  };
}

/**
 * Creates the optional Lighthouse collector. Each run launches its own Chromium with a
 * debugging port, runs Lighthouse, and closes the browser. Runs are queued so at most one
 * Lighthouse audit is in progress. A failed or cancelled run never throws to the caller.
 */
export function createLighthouseCollector(config: LighthouseCollectorConfig): LighthouseCollector {
  const runner = config.runner ?? defaultLighthouseRunner;
  const getPort = config.getFreePort ?? getFreePort;
  let queue: Promise<unknown> = Promise.resolve();

  const runOne = async (input: LighthouseRunInput): Promise<LighthouseOutcome> => {
    if (isAborted(input.signal)) {
      return outcome(input, 'cancelled', { error: 'Cancelled before Lighthouse started.' });
    }
    if (config.acceptUngatedSubresources !== true) {
      return outcome(input, 'blocked', {
        error: 'Lighthouse loads subresources outside the browser request guard; set acceptUngatedSubresources to run it.',
      });
    }
    const timeoutMs = input.timeoutMs ?? config.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS;
    const throttlingMethod = input.throttlingMethod ?? config.defaultThrottlingMethod ?? 'simulate';
    let handle: LighthouseBrowserHandle | null = null;
    try {
      const port = await getPort();
      handle = await config.launchBrowser({ port });
      const raw = await raceWithLimits(
        runner({ url: input.url, formFactor: input.formFactor, port, timeoutMs, throttlingMethod }),
        timeoutMs,
        input.signal,
      );
      const { report, metrics } = normalizeLighthouseResult(raw, input.formFactor);
      return outcome(input, 'completed', { report, metrics });
    } catch (error) {
      return outcome(input, isAborted(input.signal) ? 'cancelled' : 'failed', { error: sanitize(error) });
    } finally {
      await handle?.close().catch(() => undefined);
    }
  };

  return {
    run(input: LighthouseRunInput): Promise<LighthouseOutcome> {
      const task = queue.then(() => runOne(input));
      queue = task.catch(() => undefined);
      return task;
    },
  };
}
