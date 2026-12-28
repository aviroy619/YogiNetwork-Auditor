import type { Browser, BrowserContext } from 'playwright';
import type { BrowserDomEvidence, BrowserViewport } from '@yoginetwork/browser-dom';

export const PAGE_HTML = `<!doctype html>
<html lang="en">
<head><title>Synthetic page</title><meta name="viewport" content="width=device-width"></head>
<body>
  <main><h1>Synthetic heading</h1><p>Synthetic body text for the audit.</p></main>
</body>
</html>`;

export function fakeDom(viewport: BrowserViewport, url: string, html: string = PAGE_HTML): BrowserDomEvidence {
  const capturedAt = '2026-01-01T00:00:00.000Z';
  return {
    provenance: { source: 'browser-dom', url, viewport: viewport.name, capturedAt, userAgent: 'synthetic' },
    viewport,
    url,
    title: 'Synthetic page',
    renderedHtml: html,
    renderedHtmlTruncated: false,
    meta: { language: 'en', viewport: 'width=device-width', title: 'Synthetic page' },
    document: { scrollWidth: viewport.width, clientWidth: viewport.width, scrollHeight: 900, clientHeight: viewport.height, horizontalOverflowPx: 0 },
    mainContent: { selector: 'main', text: 'Synthetic heading Synthetic body text for the audit.', rect: { x: 0, y: 0, width: viewport.width, height: 300 }, visible: true },
    bodyText: 'Synthetic heading Synthetic body text for the audit.',
    headings: [],
    links: [],
    business: { names: [], addresses: [], phones: [], emails: [], hoursRaw: [], mapsLinks: [], telLinks: [], whatsappLinks: [] },
    structuredData: { jsonLd: [], jsonLdParseErrors: 0, microdataScopes: 0, rdfaScopes: 0, types: [] },
    ctas: [],
    interactiveElements: [],
    overlaps: [],
    popups: [],
    stickyElements: [],
    forms: [],
    images: [],
    consent: { detected: false, recorded: 'unknown', indicators: [], controls: [], rect: null, coversContent: null },
    performance: { navigation: null, paint: { firstPaintMs: null, firstContentfulPaintMs: null }, resources: [], resourceCount: 0, resourcesTruncated: false },
    limitations: [],
  };
}

export interface RouteDecision {
  url: string;
  decision: 'continue' | 'abort';
  reason?: string;
}

export interface FakeBrowserOptions {
  /** Subresource URLs the fake page requests during navigation. */
  subresources?: readonly string[];
  /** Target URLs whose navigation should throw. */
  failUrls?: readonly string[];
  /** Simulated navigation latency in ms. */
  latencyMs?: number;
}

/**
 * Minimal stand-in for Playwright's Browser. It records every context option, route
 * decision, evaluation and close so tests can assert on the adapter's behaviour.
 */
export class FakeBrowser {
  readonly contextOptions: Record<string, unknown>[] = [];
  readonly routeDecisions: RouteDecision[] = [];
  readonly gotoUrls: string[] = [];
  readonly evaluatedViewports: string[] = [];
  contextsClosed = 0;
  browserClosed = false;
  maxInFlight = 0;
  private inFlight = 0;
  private routeHandler: ((route: unknown, request: unknown) => Promise<void>) | null = null;

  constructor(private readonly options: FakeBrowserOptions = {}) {}

  asBrowser(): Browser {
    return this as unknown as Browser;
  }

  async newContext(contextOptions: Record<string, unknown>): Promise<BrowserContext> {
    this.contextOptions.push(contextOptions);
    const browser = this;
    let currentUrl = 'about:blank';
    const context = {
      async route(_pattern: string, handler: (route: unknown, request: unknown) => Promise<void>): Promise<void> {
        browser.routeHandler = handler;
      },
      async newPage() {
        return {
          on(): void {
            // Events are not needed by the fake: responses are returned directly.
          },
          async goto(url: string): Promise<unknown> {
            currentUrl = url;
            browser.gotoUrls.push(url);
            browser.inFlight += 1;
            browser.maxInFlight = Math.max(browser.maxInFlight, browser.inFlight);
            try {
              if (browser.options.latencyMs) {
                await new Promise((resolve) => setTimeout(resolve, browser.options.latencyMs));
              }
              if (browser.options.failUrls?.includes(url)) {
                throw new Error(`net::ERR_CONNECTION_REFUSED at ${url}?token=abc123`);
              }
              for (const subresource of browser.options.subresources ?? []) {
                await browser.dispatchRequest(subresource);
              }
            } finally {
              browser.inFlight -= 1;
            }
            return fakeResponse(url);
          },
          url(): string {
            return currentUrl;
          },
          async evaluate(_fn: unknown, arg: { viewport: BrowserViewport }): Promise<BrowserDomEvidence> {
            browser.evaluatedViewports.push(arg.viewport.name);
            return fakeDom(arg.viewport, currentUrl);
          },
        };
      },
      async close(): Promise<void> {
        browser.contextsClosed += 1;
      },
    };
    return context as unknown as BrowserContext;
  }

  async close(): Promise<void> {
    this.browserClosed = true;
  }

  private async dispatchRequest(url: string): Promise<void> {
    const handler = this.routeHandler;
    if (handler === null) {
      throw new Error('Route handler was not registered before navigation.');
    }
    const decisions = this.routeDecisions;
    let decided = false;
    await handler(
      {
        async continue(): Promise<void> {
          if (!decided) {
            decided = true;
            decisions.push({ url, decision: 'continue' });
          }
        },
        async abort(reason?: string): Promise<void> {
          if (!decided) {
            decided = true;
            decisions.push({ url, decision: 'abort', ...(reason !== undefined ? { reason } : {}) });
          }
        },
      },
      { url: () => url, method: () => 'GET', resourceType: () => 'image' },
    );
  }
}

function fakeResponse(url: string) {
  return {
    status: () => 200,
    statusText: () => 'OK',
    url: () => url,
    allHeaders: async (): Promise<Record<string, string>> => ({
      'content-type': 'text/html; charset=utf-8',
      'set-cookie': 'session=secret-value',
    }),
    request: () => ({
      redirectedFrom: () => null,
      url: () => url,
      method: () => 'GET',
      resourceType: () => 'document',
      response: async () => null,
    }),
  };
}

export const publicDnsLookup = async (): Promise<readonly string[]> => ['93.184.216.34'];
