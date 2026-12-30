import { createRequire } from 'node:module';
import type { Page } from 'playwright';
import { runAxeInPage, type AxeRunOptions } from './in-page.js';
import { normalizeAxeResults } from './normalize.js';
import { AXE_DISCLAIMER, EMPTY_AXE_COUNTS, type AxeCollectionOptions, type AxeCollectionResult } from './types.js';

const requireFromHere = createRequire(import.meta.url);
const DEFAULT_TIMEOUT_MS = 30_000;

/** Loads the axe-core browser script from the installed package. */
export function loadAxeSource(): string {
  const loaded: unknown = requireFromHere('axe-core');
  if (typeof loaded === 'object' && loaded !== null && 'source' in loaded && typeof loaded.source === 'string') {
    return loaded.source;
  }
  throw new Error('axe-core did not expose its browser source.');
}

function withTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`axe-core run timed out after ${timeoutMs} ms.`)), timeoutMs);
  });
  // Swallow a late rejection from the abandoned run; the caller already has the timeout error.
  work.catch(() => undefined);
  return Promise.race([work, timeout]).finally(() => {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  });
}

function failedResult(error: unknown): AxeCollectionResult {
  const message = error instanceof Error ? error.message : String(error);
  return {
    status: 'failed',
    error: message.slice(0, 300),
    results: null,
    counts: { ...EMPTY_AXE_COUNTS },
    violationWcagTags: [],
    disclaimer: AXE_DISCLAIMER,
  };
}

/**
 * Runs axe-core against the currently rendered page of a Playwright page.
 * Failures are returned as `status: 'failed'` so other audit work is not affected.
 */
export async function runAxeOnPage(page: Page, options: AxeCollectionOptions = {}): Promise<AxeCollectionResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  try {
    const source = loadAxeSource();
    const runOptions: AxeRunOptions = { tags: options.tags ?? [] };
    const raw = await withTimeout((async () => {
      // Keep the handle to our own <script> element only; website scripts are never touched.
      const scriptHandle = await page.addScriptTag({ content: source }).catch(async () => {
        // A strict Content-Security-Policy blocks inline scripts, so load axe-core through the browser instead.
        await page.evaluate(source);
        return null;
      });
      try {
        return await page.evaluate(runAxeInPage, runOptions);
      } finally {
        await scriptHandle?.evaluate((element) => { element.parentNode?.removeChild(element); }).catch(() => undefined);
        await scriptHandle?.dispose().catch(() => undefined);
      }
    })(), timeoutMs);
    return normalizeAxeResults(raw, options);
  } catch (error) {
    return failedResult(error);
  }
}
