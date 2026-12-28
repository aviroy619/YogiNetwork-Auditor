import {
  collectBrowserDomEvidence,
  type BrowserDomEvidence,
  type BrowserDomOptions,
} from '@yoginetwork/browser-dom';

const MOBILE_MAX_WIDTH = 768;

/** Read buffered paint and layout shifts without changing the audited page. */
async function readVitalsInTab(): Promise<{ lcpMs: number | null; cls: number | null }> {
  return new Promise((resolve) => {
    let lcpMs: number | null = null;
    const shifts: { startTime: number; value: number }[] = [];
    const observers: PerformanceObserver[] = [];
    try {
      const lcp = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) lcpMs = entry.startTime;
      });
      lcp.observe({ type: 'largest-contentful-paint', buffered: true }); observers.push(lcp);
    } catch { /* unavailable in this document */ }
    try {
      const cls = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean };
          if (!shift.hadRecentInput && typeof shift.value === 'number') shifts.push({ startTime: shift.startTime, value: shift.value });
        }
      });
      cls.observe({ type: 'layout-shift', buffered: true }); observers.push(cls);
    } catch { /* unavailable in this document */ }
    setTimeout(() => {
      observers.forEach((observer) => observer.disconnect());
      let max = 0; let sum = 0; let first = 0; let previous = 0;
      for (const shift of shifts.sort((a, b) => a.startTime - b.startTime)) {
        if (sum === 0 || shift.startTime - previous > 1000 || shift.startTime - first > 5000) { sum = 0; first = shift.startTime; }
        sum += shift.value; previous = shift.startTime; max = Math.max(max, sum);
      }
      resolve({ lcpMs, cls: shifts.length ? max : null });
    }, 100);
  });
}

/** Serialised into the page: reads the current viewport size only. */
function readViewportInTab(): { width: number; height: number; deviceScaleFactor: number } {
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    deviceScaleFactor: window.devicePixelRatio,
  };
}

/** Checks the shape of a value returned from the page before it is used as evidence. */
export function isBrowserDomEvidence(value: unknown): value is BrowserDomEvidence {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as { url?: unknown; renderedHtml?: unknown; performance?: unknown };
  return (
    typeof candidate.url === 'string' &&
    typeof candidate.renderedHtml === 'string' &&
    typeof candidate.performance === 'object' &&
    candidate.performance !== null
  );
}

/**
 * Captures the rendered DOM and page timings of the tab. Read-only: no clicks, no typing,
 * no consent changes. The viewport is the user's current window size.
 */
export async function collectDomFromTab(tabId: number): Promise<BrowserDomEvidence> {
  const [sizeInjection] = await chrome.scripting.executeScript({ target: { tabId }, func: readViewportInTab });
  const size = sizeInjection?.result;
  if (size === undefined || size === null) {
    throw new Error('The page did not report its viewport size.');
  }
  const isMobile = size.width < MOBILE_MAX_WIDTH;
  const options: BrowserDomOptions = {
    viewport: {
      name: isMobile ? 'mobile' : 'desktop',
      width: size.width,
      height: size.height,
      deviceScaleFactor: size.deviceScaleFactor,
      isMobile,
    },
    maxRenderedHtmlChars: 2_000_000,
  };
  const [domInjection] = await chrome.scripting.executeScript({
    target: { tabId },
    func: collectBrowserDomEvidence,
    args: [options],
  });
  const evidence = domInjection?.result;
  if (!isBrowserDomEvidence(evidence)) {
    throw new Error('The page did not return DOM evidence.');
  }
  try {
    const [vitals] = await chrome.scripting.executeScript({ target: { tabId }, func: readVitalsInTab });
    evidence.performance.lcpMs = vitals?.result?.lcpMs ?? null;
    evidence.performance.cls = vitals?.result?.cls ?? null;
  } catch {
    evidence.performance.lcpMs = null;
    evidence.performance.cls = null;
  }
  return evidence;
}
