import { collectHtmlEvidence } from '@yoginetwork/collector-html';
import type { HtmlCollectorOptions, HtmlPageEvidence } from '@yoginetwork/collector-html';
import type { CrawlPage, CrawlReport } from '@yoginetwork/crawler';
import type { BrowserDomEvidence } from '@yoginetwork/browser-dom';
import type {
  ClickableElementEvidence,
  CtaEvidence,
  FormEvidence,
  PopupEvidence,
  StickyElementEvidence,
  ViewportEvidence,
} from '@yoginetwork/rules-conversion';
import type { PagePerformanceEvidence, ResourceEvidence } from '@yoginetwork/rules-performance';
import type { NetworkObservation } from '@yoginetwork/rules-tracking';
import type {
  BrowserAuditViewport,
  BrowserNetworkEvidence,
  BrowserPageAudit,
  BrowserResponseEvidence,
} from './types.js';

function normalize(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

function responseRedirectChain(response: BrowserResponseEvidence | null) {
  return (response?.redirectChain ?? []).map((hop) => ({
    url: hop.url,
    statusCode: hop.statusCode ?? 0,
    location: null,
  }));
}

/** Builds the minimal synthetic crawl report needed to reuse the HTML collector. */
export function createRenderedReport(
  targetUrl: string,
  dom: BrowserDomEvidence,
  response: BrowserResponseEvidence | null,
): CrawlReport {
  const statusCode = response?.statusCode ?? null;
  const failed = statusCode !== null && statusCode >= 400;
  const page: CrawlPage = {
    url: targetUrl,
    requestedUrl: targetUrl,
    finalUrl: dom.url,
    status: failed ? 'error' : 'ok',
    statusCode,
    error: failed ? `http-${statusCode}` : null,
    contentType: response?.contentType ?? null,
    charset: null,
    ttfbMs: dom.performance.navigation?.ttfbMs ?? null,
    responseSizeBytes: dom.performance.navigation?.encodedBodySizeBytes ?? null,
    truncated: dom.renderedHtmlTruncated,
    redirectChain: responseRedirectChain(response),
    headers: response?.headers ?? {},
    depth: 0,
    referrer: null,
    discovery: 'start',
    links: { internal: [], external: [] },
    html: dom.renderedHtml,
  };
  const capturedAt = dom.provenance.capturedAt;
  return {
    startUrl: targetUrl,
    startOrigin: new URL(dom.url).origin,
    mode: 'single',
    status: 'completed',
    completionReasons: [],
    pages: [page],
    robots: null,
    sitemaps: [],
    coverage: {
      discovered: 1,
      crawled: 1,
      failed: failed ? 1 : 0,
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
    startedAt: capturedAt,
    finishedAt: capturedAt,
    durationMs: 0,
  };
}

/** Runs the existing HTML collector over the rendered HTML of one viewport. */
export function buildRenderedHtmlEvidence(
  targetUrl: string,
  dom: BrowserDomEvidence,
  response: BrowserResponseEvidence | null,
  options?: HtmlCollectorOptions,
): HtmlPageEvidence {
  const evidence = collectHtmlEvidence(createRenderedReport(targetUrl, dom, response), options);
  const page = evidence.pages[0];
  if (page === undefined) {
    throw new Error('HTML collector returned no page for rendered HTML.');
  }
  return page;
}

function ctaKey(text: string, href: string | null): string {
  return `${normalize(text)}|${href ?? ''}`;
}

/** Merges per-viewport CTA visibility into the conversion contract. */
export function mergeCtas(
  base: readonly CtaEvidence[] | null | undefined,
  doms: readonly { viewport: BrowserAuditViewport; dom: BrowserDomEvidence }[],
): CtaEvidence[] | null | undefined {
  const merged = new Map<string, CtaEvidence>();
  for (const cta of base ?? []) {
    merged.set(ctaKey(cta.text ?? '', cta.href ?? null), {
      selector: cta.selector,
      text: cta.text,
      href: cta.href ?? null,
      primary: cta.primary ?? null,
      destination: cta.destination ?? null,
      visibility: { ...(cta.visibility ?? {}) },
    });
  }

  for (const snapshot of doms) {
    for (const cta of snapshot.dom.ctas) {
      const key = ctaKey(cta.text, cta.href);
      let entry = merged.get(key);
      if (entry === undefined) {
        entry = {
          selector: cta.selector,
          text: cta.text,
          href: cta.href,
          primary: cta.primary,
          visibility: {},
        };
        merged.set(key, entry);
      }
      const visibility = entry.visibility ?? {};
      visibility[snapshot.viewport.name] = {
        visible: cta.visible,
        inViewport: cta.inViewport,
        rect: cta.rect,
      };
      entry.visibility = visibility;
    }
  }

  if (base === undefined && merged.size === 0) {
    return undefined;
  }
  if (base === null && merged.size === 0) {
    return null;
  }
  return [...merged.values()];
}

/** Converts measured DOM geometry into the conversion viewport contract. */
export function buildViewportEvidence(
  doms: readonly { viewport: BrowserAuditViewport; dom: BrowserDomEvidence }[],
): ViewportEvidence[] {
  return doms.map((snapshot) => ({
    name: snapshot.viewport.name,
    width: snapshot.viewport.width,
    height: snapshot.viewport.height,
    horizontalOverflowPx: snapshot.dom.document.horizontalOverflowPx,
    interactiveElements: snapshot.dom.interactiveElements.map((element) => ({
      selector: element.selector,
      text: element.text,
      role: element.role,
      href: element.href,
      hasHandler: null,
      disabled: element.disabled,
      rect: element.rect,
      visible: element.visible,
    })),
  }));
}

export function buildClickableElements(primary: BrowserDomEvidence): ClickableElementEvidence[] {
  return primary.interactiveElements.map((element) => ({
    selector: element.selector,
    text: element.text,
    role: element.role,
    href: element.href,
    hasHandler: null,
    disabled: element.disabled,
  }));
}

export function mergePopups(
  doms: readonly { viewport: BrowserAuditViewport; dom: BrowserDomEvidence }[],
): PopupEvidence[] {
  return doms.flatMap((snapshot) => snapshot.dom.popups.map((popup) => ({
    kind: popup.kind,
    viewport: snapshot.viewport.name,
    visible: popup.visible,
    coversPrimaryContent: popup.coversPrimaryContent,
    dismissible: popup.dismissible,
  })));
}

export function mergeStickyElements(
  doms: readonly { viewport: BrowserAuditViewport; dom: BrowserDomEvidence }[],
): StickyElementEvidence[] {
  return doms.flatMap((snapshot) => snapshot.dom.stickyElements.map((sticky) => ({
    kind: sticky.kind,
    viewport: snapshot.viewport.name,
    coversContent: sticky.coversContent,
    coversControls: sticky.coversControls,
    heightPx: sticky.heightPx,
  })));
}

export function mergeForms(
  base: readonly FormEvidence[] | null | undefined,
  primary: BrowserDomEvidence,
): FormEvidence[] | null | undefined {
  if (base === undefined || base === null) {
    return base;
  }
  return base.map((form, index) => {
    const measured = primary.forms[index];
    if (measured === undefined || form.submitButton === undefined || form.submitButton === null) {
      return form;
    }
    return {
      ...form,
      submitButton: {
        ...form.submitButton,
        visible: measured.submitButton?.visible ?? form.submitButton.visible,
        disabled: measured.submitButton?.disabled ?? form.submitButton.disabled,
      },
    };
  });
}

export function mergePerformanceEvidence(
  primary: BrowserDomEvidence,
  statusCode: number | null,
): PagePerformanceEvidence {
  const viewport = primary.viewport;
  const device = viewport.name === 'mobile' ? 'mobile' : 'desktop';
  const navigation = primary.performance.navigation;
  const resources: ResourceEvidence[] = primary.performance.resources.map((resource) => ({
    url: resource.url,
    type: resource.type,
    statusCode: null,
    transferSizeBytes: resource.transferSizeBytes,
    decodedSizeBytes: resource.decodedBodySizeBytes,
    contentType: null,
    contentEncoding: null,
    cacheControl: null,
    // Resource Timing never exposes response headers.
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
  const fcp = primary.performance.paint.firstContentfulPaintMs;
  return {
    url: primary.url,
    context: {
      source: 'browser',
      device,
      viewport: { width: viewport.width, height: viewport.height },
      conditions: 'cold-load; playwright-chromium; no throttling',
      capturedAt: primary.provenance.capturedAt,
    },
    server: navigation === null ? null : { url: primary.url, ttfbMs: navigation.ttfbMs, statusCode },
    redirect: null,
    resources,
    metrics: fcp === null ? null : { source: 'browser', device, fcpMs: fcp },
  };
}

export function mergeTrackingEvidence(
  html: HtmlPageEvidence,
  primary: BrowserDomEvidence,
  networks: readonly BrowserNetworkEvidence[],
): HtmlPageEvidence['tracking'] {
  const observations = new Map<string, NetworkObservation>();
  for (const network of networks) {
    for (const observation of network.observations) {
      const key = `${observation.url}|${observation.method ?? ''}|${observation.statusCode ?? ''}|${observation.failed === true ? 'failed' : 'ok'}`;
      observations.set(key, observation);
    }
  }
  return {
    url: html.tracking.url,
    tags: html.tracking.tags,
    requests: [...observations.values()],
    consent: {
      detected: primary.consent.detected,
      recorded: 'unknown',
      gatingObserved: null,
      beforeConsentRequests: null,
      requestsWhileDenied: null,
    },
    payloadSamples: html.tracking.payloadSamples,
    scriptSamples: html.tracking.scriptSamples,
    pageviewCount: undefined,
    conversionEvents: undefined,
    serverSide: undefined,
  };
}

/** Merges rendered HTML evidence with browser measurements into rule-ready evidence. */
export function mergePageAudit(
  html: HtmlPageEvidence,
  snapshots: readonly { viewport: BrowserAuditViewport; dom: BrowserDomEvidence; network: BrowserNetworkEvidence }[],
  statusCode: number | null,
): BrowserPageAudit {
  const primary = snapshots[0];
  if (primary === undefined) {
    throw new Error('A browser page audit requires at least one viewport snapshot.');
  }
  return {
    technicalSeo: html.technicalSeo,
    localSeo: html.localSeo,
    schema: html.schema,
    conversion: {
      ...html.conversion,
      ctas: mergeCtas(html.conversion.ctas, snapshots),
      forms: mergeForms(html.conversion.forms, primary.dom),
      clickableElements: buildClickableElements(primary.dom),
      viewports: buildViewportEvidence(snapshots),
      popups: mergePopups(snapshots),
      stickyElements: mergeStickyElements(snapshots),
    },
    tracking: mergeTrackingEvidence(html, primary.dom, snapshots.map((snapshot) => snapshot.network)),
    performance: mergePerformanceEvidence(primary.dom, statusCode),
  };
}
