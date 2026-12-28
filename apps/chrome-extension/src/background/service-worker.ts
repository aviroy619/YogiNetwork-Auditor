import { collectAxeFromTab } from '../audit/axe-in-tab.js';
import { collectDomFromTab } from '../audit/collect-dom.js';
import { runPageAuditDetailed } from '../audit/run-audit.js';
import {
  isAuditableUrl,
  isRunAuditRequest,
  sanitizeErrorMessage,
  type AuditResponse,
} from '../shared/messages.js';

/** Runs one read-only audit of a tab. Never throws: every failure becomes an error response. */
async function runAuditForTab(tabId: number): Promise<AuditResponse> {
  try {
    const tab = await chrome.tabs.get(tabId);
    const url = tab.url;
    if (url === undefined || !isAuditableUrl(url)) {
      return { ok: false, error: 'Only http and https pages can be audited.' };
    }
    // DOM capture is required; axe is optional, so an axe failure still leaves the other checks running.
    const dom = await collectDomFromTab(tabId);
    const axe = await collectAxeFromTab(tabId);
    const result = await runPageAuditDetailed({
      capture: {
        url: dom.url,
        viewport: dom.viewport,
        capturedAt: dom.provenance.capturedAt,
        renderedHtml: dom.renderedHtml,
        renderedHtmlTruncated: dom.renderedHtmlTruncated,
        performance: dom.performance,
      },
      axe: axe.results,
    });
    return { ok: true, report: result.report, localBusinessApplicable: result.localBusinessApplicable };
  } catch (error) {
    return { ok: false, error: sanitizeErrorMessage(error) };
  }
}

// Audits run strictly one at a time, so two popups or clicks never inject into the same tab concurrently.
let queue: Promise<void> = Promise.resolve();

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (!isRunAuditRequest(message)) {
    return false;
  }
  const tabId = message.tabId;
  queue = queue
    .then(() => runAuditForTab(tabId))
    .then((response) => {
      sendResponse(response);
    })
    .catch((error: unknown) => {
      sendResponse({ ok: false, error: sanitizeErrorMessage(error) });
    });
  // Returning true keeps the message channel open for the asynchronous response.
  return true;
});
