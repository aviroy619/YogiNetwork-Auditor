import {
  collectBrowserDomEvidence,
  type BrowserDomEvidence,
  type BrowserDomOptions,
} from '@yoginetwork/browser-dom';

const MOBILE_MAX_WIDTH = 768;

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
  return evidence;
}
