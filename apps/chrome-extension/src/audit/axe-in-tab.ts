import {
  AXE_DISCLAIMER,
  EMPTY_AXE_COUNTS,
  normalizeAxeResults,
  type AxeCollectionOptions,
  type AxeCollectionResult,
} from '@yoginetwork/axe';
import { sanitizeErrorMessage } from '../shared/messages.js';

/** Path of the axe-core script inside the extension package, copied there by the build. */
export const AXE_VENDOR_FILE = 'vendor/axe.min.js';

const AXE_OPTIONS: AxeCollectionOptions = {
  tags: [],
  includeHtml: false,
  maxResultsPerBucket: 200,
  maxNodesPerResult: 50,
  timeoutMs: 30_000,
};

interface AxeGlobal {
  run(context: Document, options: Record<string, unknown>): Promise<unknown>;
}

/**
 * Serialised by chrome.scripting and run in the page, so it must not reference module scope.
 * It only reads the DOM: no clicks, no typing, no writes.
 */
function runAxeInTab(): Promise<unknown> {
  const axeGlobal = (globalThis as unknown as { axe?: AxeGlobal }).axe;
  if (axeGlobal === undefined) {
    return Promise.reject(new Error('axe-core did not load in the page.'));
  }
  return axeGlobal.run(document, {
    resultTypes: ['violations', 'passes', 'incomplete', 'inapplicable'],
  });
}

/**
 * Injects the bundled axe-core into the tab and runs it read-only.
 * Failures (restricted pages, navigation during the run) are returned as a failed result, never thrown.
 */
export async function collectAxeFromTab(tabId: number): Promise<AxeCollectionResult> {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: [AXE_VENDOR_FILE] });
    const [injection] = await chrome.scripting.executeScript({ target: { tabId }, func: runAxeInTab });
    return normalizeAxeResults(injection?.result, AXE_OPTIONS);
  } catch (error) {
    return {
      status: 'failed',
      error: sanitizeErrorMessage(error),
      results: null,
      counts: { ...EMPTY_AXE_COUNTS },
      violationWcagTags: [],
      disclaimer: AXE_DISCLAIMER,
    };
  }
}
