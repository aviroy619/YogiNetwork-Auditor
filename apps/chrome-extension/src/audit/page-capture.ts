import type { BrowserPerformanceEvidence, BrowserViewport } from '@yoginetwork/browser-dom';
import type { CrawlPage, CrawlReport } from '@yoginetwork/crawler';
import type { PagePerformanceEvidence, ResourceEvidence } from '@yoginetwork/rules-performance';

/**
 * The part of a browser-dom capture the page audit reads. Kept narrow so it can be
 * built in tests without a live page.
 */
export interface PageCapture {
  url: string;
  viewport: BrowserViewport;
  capturedAt: string;
  renderedHtml: string;
  renderedHtmlTruncated: boolean;
  performance: BrowserPerformanceEvidence;
}

/**
 * Wraps the rendered page as a one-page crawl report so the HTML collector can run on it.
 * The HTTP status is not visible to an in-page script, so it is recorded as unknown.
 */
export function createRenderedPageReport(capture: PageCapture): CrawlReport {
  const navigation = capture.performance.navigation;
  const page: CrawlPage = {
    url: capture.url,
    requestedUrl: capture.url,
    finalUrl: capture.url,
    status: 'ok',
    statusCode: null,
    error: null,
    contentType: null,
    charset: null,
    ttfbMs: navigation?.ttfbMs ?? null,
    responseSizeBytes: navigation?.encodedBodySizeBytes ?? null,
    truncated: capture.renderedHtmlTruncated,
    redirectChain: [],
    headers: {},
    depth: 0,
    referrer: null,
    discovery: 'start',
    links: { internal: [], external: [] },
    html: capture.renderedHtml,
  };
  return {
    startUrl: capture.url,
    startOrigin: new URL(capture.url).origin,
    mode: 'single',
    status: 'completed',
    completionReasons: [],
    pages: [page],
    robots: null,
    sitemaps: [],
    coverage: {
      discovered: 1,
      crawled: 1,
      failed: 0,
      blocked: 0,
      timedOut: 0,
      robotsBlocked: 0,
      skipped: 0,
      queryTrapSkipped: 0,
      calendarTrapSkipped: 0,
      outOfScopeSkipped: 0,
      maxPagesReached: false,
      maxDepthReached: false,
    },
    startedAt: capture.capturedAt,
    finishedAt: capture.capturedAt,
    durationMs: 0,
  };
}

/**
 * Lab performance for this one page load: timing and paint from the browser, plus resource timings.
 * Labelled as browser measurements; no field (real-user) data is produced.
 */
export function buildPagePerformance(capture: PageCapture): PagePerformanceEvidence {
  const viewport = capture.viewport;
  const device = viewport.name === 'mobile' ? 'mobile' : 'desktop';
  const navigation = capture.performance.navigation;
  const resources: ResourceEvidence[] = capture.performance.resources.map((resource) => ({
    url: resource.url,
    type: resource.type,
    statusCode: null,
    transferSizeBytes: resource.transferSizeBytes,
    decodedSizeBytes: resource.decodedBodySizeBytes,
    contentType: null,
    contentEncoding: null,
    cacheControl: null,
    // Resource Timing never exposes response headers, so Cache-Control is unknown here.
    headersRead: false,
    thirdParty: resource.thirdParty,
    durationMs: resource.durationMs,
    naturalWidth: null,
    naturalHeight: null,
    renderedWidth: null,
    renderedHeight: null,
    hasWidthAttribute: null,
    hasHeightAttribute: null,
    fontDisplay: null,
    renderBlocking: null,
  }));
  const fcp = capture.performance.paint.firstContentfulPaintMs;
  const lcp = capture.performance.lcpMs ?? null;
  const cls = capture.performance.cls ?? null;
  return {
    url: capture.url,
    context: {
      source: 'browser',
      device,
      viewport: { width: viewport.width, height: viewport.height },
      conditions: 'single page load in the user browser; no throttling applied',
      capturedAt: capture.capturedAt,
    },
    server: navigation === null ? null : { url: capture.url, ttfbMs: navigation.ttfbMs, statusCode: null },
    redirect: null,
    resources,
    metrics: fcp === null && lcp === null && cls === null ? null : { source: 'browser', device, fcpMs: fcp, lcpMs: lcp, cls },
  };
}
