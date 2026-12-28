import { chromium } from 'playwright';
import type { Browser, BrowserContext, Page, Request as PlaywrightRequest, Response as PlaywrightResponse } from 'playwright';
import type { AxeCollectionOptions, AxeCollectionResult } from '@yoginetwork/axe';
import type { LighthouseCollector, LighthouseOutcome } from '@yoginetwork/lighthouse';
import type { LighthouseReportEvidence } from '@yoginetwork/rules-performance';
import { collectBrowserDomEvidence } from '@yoginetwork/browser-dom';
import type { BrowserDomEvidence, BrowserDomOptions } from '@yoginetwork/browser-dom';
import { collectHtmlEvidence, unverifiedChecks } from '@yoginetwork/collector-html';
import type { HtmlCollectorOptions, HtmlPageEvidence } from '@yoginetwork/collector-html';
import type { CrawlReport, DnsLookup } from '@yoginetwork/crawler';
import { BrowserNetworkRecorder } from './network.js';
import { redactNetworkUrl, sanitizeError, sanitizeHeaders } from './redact.js';
import { buildRenderedHtmlEvidence, createRenderedReport, mergePageAudit } from './merge.js';
import { DestinationGate, isLocalResourceUrl } from './safety.js';
import type {
  BrowserAuditData,
  BrowserAuditOptions,
  BrowserAuditPage,
  BrowserAuditResult,
  BrowserAuditUnverifiedCheck,
  BrowserAuditViewport,
  BrowserPageAudit,
  BrowserResponseEvidence,
  BrowserViewportSnapshot,
} from './types.js';

/** Default desktop and mobile viewports used when none are configured. */
export const DEFAULT_VIEWPORTS: readonly BrowserAuditViewport[] = [
  { name: 'desktop', width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false },
  { name: 'mobile', width: 390, height: 844, deviceScaleFactor: 3, isMobile: true },
];

const DEFAULT_MAX_PAGES = 5;
const DEFAULT_CONCURRENCY = 1;
const DEFAULT_NAVIGATION_TIMEOUT_MS = 30_000;
const DEFAULT_SETTLE_MS = 500;
const DEFAULT_MAX_NETWORK_EVENTS = 500;
const DEFAULT_MAX_RENDERED_HTML_CHARS = 2_000_000;
const MAX_REDIRECT_HOPS = 20;

/** Checks that the browser measurements in this package actually verify. Others stay unverified. */
const MEASURED_CHECK_IDS: ReadonlySet<string> = new Set([
  'browser.visibility',
  'browser.popups',
  'browser.layout',
  'browser.rendered-content',
]);

/**
 * Injection points. Production uses Playwright's bundled Chromium; tests inject
 * a fake launcher so the adapter's safety and lifecycle logic runs without a browser.
 */
export interface BrowserAuditDependencies {
  launch?: (options: { headless: boolean; executablePath?: string }) => Promise<Browser>;
  dnsLookup?: DnsLookup;
  /** Optional axe-core runner (e.g. from "@yoginetwork/axe/node"). Only used when options.axe.enabled. */
  runAxe?: AxePageRunner;
  /** Optional Lighthouse collector (from "@yoginetwork/lighthouse"). Only used when options.lighthouse.enabled. */
  lighthouse?: LighthouseCollector;
}

export type AxePageRunner = (page: Page, options: AxeCollectionOptions) => Promise<AxeCollectionResult>;

/** Optional collectors resolved once per run. Null when not supplied. */
interface OptionalCollectors {
  runAxe: AxePageRunner | null;
  lighthouse: LighthouseCollector | null;
}

interface NormalizedSettings {
  viewports: readonly BrowserAuditViewport[];
  maxPages: number;
  concurrency: number;
  navigationTimeoutMs: number;
  settleMs: number;
  waitUntil: 'load' | 'domcontentloaded' | 'networkidle';
  allowPrivateAddresses: boolean;
  blockUnsafeRequests: boolean;
  headless: boolean;
  chromiumExecutablePath: string | undefined;
  userAgent: string | undefined;
  serviceWorkers: 'allow' | 'block';
  maxNetworkEvents: number;
  maxRenderedHtmlChars: number;
  htmlCollectorOptions: HtmlCollectorOptions | undefined;
  axe: NonNullable<BrowserAuditOptions['axe']> | null;
  lighthouse: NonNullable<BrowserAuditOptions['lighthouse']> | null;
}

interface CapturedViewport {
  viewport: BrowserAuditViewport;
  dom: BrowserDomEvidence;
  network: BrowserViewportSnapshot['network'];
  response: BrowserResponseEvidence | null;
  htmlEvidence: HtmlPageEvidence;
  axe: AxeCollectionResult | undefined;
}

interface TargetOutcome {
  page: BrowserAuditPage;
  /** Rendered report of the primary viewport; present only for audited pages. */
  report: CrawlReport | null;
}

function clampInteger(value: number | undefined, min: number, max: number, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  if (!Number.isFinite(value)) {
    throw new RangeError(`Expected a finite number, received ${String(value)}.`);
  }
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function normalizeViewports(viewports: readonly BrowserAuditViewport[] | undefined): readonly BrowserAuditViewport[] {
  const list = viewports ?? DEFAULT_VIEWPORTS;
  if (list.length === 0) {
    throw new RangeError('At least one viewport is required.');
  }
  const names = new Set<string>();
  return list.map((viewport) => {
    if (viewport.name !== 'desktop' && viewport.name !== 'mobile') {
      throw new RangeError(`Unsupported viewport name: ${String(viewport.name)}.`);
    }
    if (names.has(viewport.name)) {
      throw new RangeError(`Viewport ${viewport.name} is configured more than once.`);
    }
    names.add(viewport.name);
    return {
      name: viewport.name,
      width: clampInteger(viewport.width, 200, 3840, 1366),
      height: clampInteger(viewport.height, 200, 4320, 768),
      deviceScaleFactor: Math.min(4, Math.max(1, viewport.deviceScaleFactor)),
      isMobile: viewport.isMobile === true,
    };
  });
}

function normalizeSettings(options: BrowserAuditOptions): NormalizedSettings {
  if (options.targets.length === 0) {
    throw new RangeError('At least one target URL must be selected for a browser audit.');
  }
  return {
    viewports: normalizeViewports(options.viewports),
    maxPages: clampInteger(options.maxPages, 1, 50, DEFAULT_MAX_PAGES),
    concurrency: clampInteger(options.concurrency, 1, 4, DEFAULT_CONCURRENCY),
    navigationTimeoutMs: clampInteger(options.navigationTimeoutMs, 1_000, 120_000, DEFAULT_NAVIGATION_TIMEOUT_MS),
    settleMs: clampInteger(options.settleMs, 0, 10_000, DEFAULT_SETTLE_MS),
    waitUntil: options.waitUntil ?? 'load',
    allowPrivateAddresses: options.allowPrivateAddresses === true,
    blockUnsafeRequests: options.blockUnsafeRequests !== false,
    headless: options.headless !== false,
    chromiumExecutablePath: options.chromiumExecutablePath,
    userAgent: options.userAgent,
    serviceWorkers: options.serviceWorkers === 'allow' ? 'allow' : 'block',
    maxNetworkEvents: clampInteger(options.maxNetworkEvents, 1, 5_000, DEFAULT_MAX_NETWORK_EVENTS),
    maxRenderedHtmlChars: clampInteger(options.maxRenderedHtmlChars, 10_000, 10_000_000, DEFAULT_MAX_RENDERED_HTML_CHARS),
    htmlCollectorOptions: options.htmlCollectorOptions,
    axe: options.axe?.enabled === true ? options.axe : null,
    lighthouse: options.lighthouse?.enabled === true ? options.lighthouse : null,
  };
}

/** Lazily launches one shared browser; every page gets its own isolated context. */
class BrowserProvider {
  private pending: Promise<Browser> | null = null;

  constructor(
    private readonly settings: NormalizedSettings,
    private readonly launch: NonNullable<BrowserAuditDependencies['launch']>,
  ) {}

  get(): Promise<Browser> {
    this.pending ??= this.launch({
      headless: this.settings.headless,
      ...(this.settings.chromiumExecutablePath !== undefined
        ? { executablePath: this.settings.chromiumExecutablePath }
        : {}),
    });
    return this.pending;
  }

  async close(): Promise<void> {
    if (this.pending === null) {
      return;
    }
    const browser = await this.pending.catch(() => null);
    await browser?.close().catch(() => undefined);
  }
}

function defaultLaunch(options: { headless: boolean; executablePath?: string }): Promise<Browser> {
  return chromium.launch({
    headless: options.headless,
    ...(options.executablePath !== undefined ? { executablePath: options.executablePath } : {}),
  });
}

/** Reads the current cancellation state; call again after every await. */
function isAborted(signal?: AbortSignal): boolean {
  return signal?.aborted === true;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function collectRedirectChain(request: PlaywrightRequest): Promise<BrowserResponseEvidence['redirectChain']> {
  const hops: { url: string; statusCode: number | null }[] = [];
  let previous = request.redirectedFrom();
  while (previous !== null && hops.length < MAX_REDIRECT_HOPS) {
    const hopResponse = await previous.response();
    hops.unshift({ url: redactNetworkUrl(previous.url()), statusCode: hopResponse?.status() ?? null });
    previous = previous.redirectedFrom();
  }
  return hops;
}

async function buildResponseEvidence(response: PlaywrightResponse): Promise<BrowserResponseEvidence> {
  const headers = sanitizeHeaders(await response.allHeaders());
  return {
    statusCode: response.status(),
    statusText: response.statusText(),
    url: redactNetworkUrl(response.url()),
    headers,
    contentType: headers['content-type'] ?? null,
    redirectChain: await collectRedirectChain(response.request()),
  };
}

function cancelledPage(url: string, startedAt: string): BrowserAuditPage {
  return {
    url,
    finalUrl: url,
    status: 'cancelled',
    error: 'Audit was cancelled before this page was rendered.',
    provenance: null,
    viewports: [],
    audit: null,
    limitations: [],
    startedAt,
    finishedAt: new Date().toISOString(),
  };
}

/**
 * Renders one viewport in a fresh, isolated context. Downloads are disabled,
 * unsafe destinations are blocked, nothing is clicked or submitted.
 */
async function captureViewport(
  browser: Browser,
  url: string,
  viewport: BrowserAuditViewport,
  settings: NormalizedSettings,
  gate: DestinationGate,
  activeContexts: Set<BrowserContext>,
  collectors: OptionalCollectors,
): Promise<CapturedViewport> {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: viewport.deviceScaleFactor,
    isMobile: viewport.isMobile,
    hasTouch: viewport.isMobile,
    ...(settings.userAgent !== undefined ? { userAgent: settings.userAgent } : {}),
    acceptDownloads: false,
    serviceWorkers: settings.serviceWorkers,
    javaScriptEnabled: true,
    permissions: [],
    ignoreHTTPSErrors: false,
  });
  activeContexts.add(context);
  try {
    const recorder = new BrowserNetworkRecorder(url, settings.maxNetworkEvents);
    await context.route('**/*', async (route, request) => {
      try {
        const requestUrl = request.url();
        const method = request.method();
        if (isLocalResourceUrl(requestUrl)) {
          await route.continue();
          return;
        }
        if (settings.blockUnsafeRequests) {
          const decision = await gate.check(requestUrl);
          if (!decision.allowed) {
            recorder.onBlocked(requestUrl, method);
            await route.abort('blockedbyclient');
            return;
          }
        }
        recorder.onRequest({ url: requestUrl, method, resourceType: request.resourceType() });
        await route.continue();
      } catch {
        await route.abort('failed').catch(() => undefined);
      }
    });

    const page = await context.newPage();
    page.on('response', (response) => {
      recorder.onResponse(response.url(), response.request().method(), response.status());
    });
    page.on('requestfailed', (request) => {
      recorder.onFailure(request.url(), request.method());
    });

    const response = await page.goto(url, { waitUntil: settings.waitUntil, timeout: settings.navigationTimeoutMs });
    if (settings.settleMs > 0) {
      await sleep(settings.settleMs);
    }
    const responseEvidence = response === null ? null : await buildResponseEvidence(response);

    const domOptions: BrowserDomOptions = {
      viewport: {
        name: viewport.name,
        width: viewport.width,
        height: viewport.height,
        deviceScaleFactor: viewport.deviceScaleFactor,
        isMobile: viewport.isMobile,
      },
      maxRenderedHtmlChars: settings.maxRenderedHtmlChars,
    };
    const dom = await page.evaluate(collectBrowserDomEvidence, domOptions);
    const network = recorder.snapshot(new Date().toISOString());
    const htmlEvidence = buildRenderedHtmlEvidence(url, dom, responseEvidence, settings.htmlCollectorOptions);
    // axe runs on the same rendered page, read-only; its failures are reported, not thrown.
    const axe = collectors.runAxe !== null && settings.axe !== null
      ? await collectors.runAxe(page, {
        tags: [...(settings.axe.tags ?? [])],
        includeHtml: settings.axe.includeHtml !== false,
        timeoutMs: settings.axe.timeoutMs,
      })
      : undefined;
    return { viewport, dom, network, response: responseEvidence, htmlEvidence, axe };
  } finally {
    activeContexts.delete(context);
    await context.close().catch(() => undefined);
  }
}

async function auditTarget(
  targetUrl: string,
  settings: NormalizedSettings,
  gate: DestinationGate,
  provider: BrowserProvider,
  activeContexts: Set<BrowserContext>,
  signal: AbortSignal | undefined,
  collectors: OptionalCollectors,
): Promise<TargetOutcome> {
  const startedAt = new Date().toISOString();
  const blocked = (reason: string): TargetOutcome => ({
    page: {
      url: targetUrl,
      finalUrl: targetUrl,
      status: 'blocked',
      error: reason,
      provenance: null,
      viewports: [],
      audit: null,
      limitations: [],
      startedAt,
      finishedAt: new Date().toISOString(),
    },
    report: null,
  });

  if (signal?.aborted === true) {
    return { page: cancelledPage(targetUrl, startedAt), report: null };
  }
  if (settings.blockUnsafeRequests) {
    const decision = await gate.check(targetUrl);
    if (!decision.allowed) {
      return blocked(`Destination blocked before navigation (${decision.reason ?? 'unsafe'}).`);
    }
  }

  try {
    const browser = await provider.get();
    const captures: CapturedViewport[] = [];
    for (const viewport of settings.viewports) {
      if (isAborted(signal)) {
        throw new Error('cancelled');
      }
      captures.push(await captureViewport(browser, targetUrl, viewport, settings, gate, activeContexts, collectors));
    }
    const primary = captures[0];
    if (primary === undefined) {
      throw new Error('No viewport was captured.');
    }

    const primaryStatus = primary.response?.statusCode ?? null;
    // Lighthouse runs after the viewport contexts are closed, one audit at a time.
    const lighthouseOutcomes = await runLighthouseFor(targetUrl, settings, collectors, signal);
    const merged = mergePageAudit(
      primary.htmlEvidence,
      captures.map((capture) => ({ viewport: capture.viewport, dom: capture.dom, network: capture.network })),
      primaryStatus,
    );
    const lighthouseReport = preferredLighthouseReport(lighthouseOutcomes);
    const audit: BrowserPageAudit = {
      ...merged,
      performance: lighthouseReport === undefined
        ? merged.performance
        : { ...merged.performance, lighthouse: lighthouseReport },
    };
    const snapshots: BrowserViewportSnapshot[] = captures.map((capture) => ({
      viewport: capture.viewport,
      dom: capture.dom,
      network: capture.network,
      response: capture.response,
      htmlEvidence: capture.htmlEvidence,
      axe: capture.axe,
      audit: {
        technicalSeo: capture.htmlEvidence.technicalSeo,
        localSeo: capture.htmlEvidence.localSeo,
        schema: capture.htmlEvidence.schema,
        conversion: audit.conversion,
        tracking: audit.tracking,
        performance: audit.performance,
      },
    }));

    const limitations = [
      ...captures.flatMap((capture) => capture.dom.limitations.map((entry) => `${capture.viewport.name}: ${entry.message}`)),
      'Only the selected page was rendered; no other pages were visited.',
      ...lighthouseLimitations(lighthouseOutcomes),
      'Consent controls were observed but never clicked; consent gating was not measured.',
    ];
    const finalUrl = primary.dom.url;
    return {
      page: {
        url: targetUrl,
        finalUrl,
        status: 'audited',
        provenance: {
          source: 'playwright-chromium',
          url: targetUrl,
          finalUrl,
          viewport: primary.viewport.name,
          capturedAt: primary.dom.provenance.capturedAt,
          renderedHtml: true,
          networkObserved: true,
          layers: { staticHtml: 'rendered-html', rendered: true, measured: true, passiveNetwork: true },
        },
        viewports: snapshots,
        ...(lighthouseOutcomes.length > 0 ? { lighthouse: lighthouseOutcomes } : {}),
        audit,
        limitations,
        startedAt,
        finishedAt: new Date().toISOString(),
      },
      report: createRenderedReport(targetUrl, primary.dom, primary.response),
    };
  } catch (error) {
    const cancelled = isAborted(signal);
    return {
      page: {
        url: targetUrl,
        finalUrl: targetUrl,
        status: cancelled ? 'cancelled' : 'failed',
        error: cancelled ? 'Audit was cancelled while this page was rendering.' : sanitizeError(error),
        provenance: null,
        viewports: [],
        audit: null,
        limitations: [],
        startedAt,
        finishedAt: new Date().toISOString(),
      },
      report: null,
    };
  }
}

/** Runs the optional Lighthouse collector for each requested form factor, skipping when cancelled. */
async function runLighthouseFor(
  url: string,
  settings: NormalizedSettings,
  collectors: OptionalCollectors,
  signal: AbortSignal | undefined,
): Promise<LighthouseOutcome[]> {
  const lighthouse = collectors.lighthouse;
  const lighthouseOptions = settings.lighthouse;
  if (lighthouse === null || lighthouseOptions === null) {
    return [];
  }
  const formFactors: readonly ('mobile' | 'desktop')[] = lighthouseOptions.formFactors ?? ['mobile'];
  const outcomes: LighthouseOutcome[] = [];
  for (const formFactor of formFactors) {
    if (isAborted(signal)) {
      break;
    }
    outcomes.push(await lighthouse.run({
      url,
      formFactor,
      timeoutMs: lighthouseOptions.timeoutMs,
      throttlingMethod: lighthouseOptions.throttlingMethod,
      signal,
    }));
  }
  return outcomes;
}

/** Prefers the mobile completed run; undefined when no run completed, so no evidence is invented. */
function preferredLighthouseReport(outcomes: readonly LighthouseOutcome[]): LighthouseReportEvidence | undefined {
  const completed = outcomes.filter((outcome) => outcome.status === 'completed' && outcome.report !== null);
  const preferred = completed.find((outcome) => outcome.formFactor === 'mobile') ?? completed[0];
  return preferred?.report ?? undefined;
}

function lighthouseLimitations(outcomes: readonly LighthouseOutcome[]): string[] {
  const notes = outcomes
    .filter((outcome) => outcome.status !== 'completed')
    .map((outcome) => `Lighthouse ${outcome.formFactor} ${outcome.status}${outcome.error !== undefined ? `: ${outcome.error}` : ''}`);
  if (outcomes.some((outcome) => outcome.status === 'completed')) {
    notes.push('Lighthouse results are lab data only; no real-user field data was collected.');
  }
  return notes;
}

function combineReports(reports: readonly CrawlReport[]): CrawlReport {
  const first = reports[0];
  if (first === undefined) {
    throw new Error('At least one rendered report is required.');
  }
  const pages = reports.flatMap((report) => report.pages);
  return {
    ...first,
    pages,
    coverage: {
      ...first.coverage,
      discovered: pages.length,
      crawled: pages.length,
      failed: pages.filter((page) => page.status === 'error').length,
    },
  };
}

/**
 * Builds the audit data for the rules. Static HTML rules run through the existing
 * HTML collector; conversion, tracking and performance use the browser-merged pages.
 * Site-wide conclusions are explicitly marked as not asserted.
 */
function buildAuditData(
  outcomes: readonly TargetOutcome[],
  htmlCollectorOptions: HtmlCollectorOptions | undefined,
): BrowserAuditData | null {
  const audited = outcomes.filter((outcome) => outcome.page.status === 'audited' && outcome.page.audit !== null && outcome.report !== null);
  if (audited.length === 0) {
    return null;
  }
  const combined = combineReports(audited.map((outcome) => outcome.report as CrawlReport));
  const base = collectHtmlEvidence(combined, htmlCollectorOptions ?? {}).auditData;
  const audits = audited.map((outcome) => outcome.page.audit as BrowserPageAudit);
  return {
    ...base,
    conversion: { ...base.conversion, pages: audits.map((audit) => audit.conversion) },
    tracking: { ...base.tracking, pages: audits.map((audit) => audit.tracking) },
    performance: { ...base.performance, pages: audits.map((audit) => audit.performance) },
    technicalSeo: {
      ...base.technicalSeo,
      site: {
        ...base.technicalSeo.site,
        crawlCoverage: { sufficient: false, pagesAudited: audited.length, pagesDiscovered: null },
        robotsTxt: null,
        sitemap: null,
      },
    } as BrowserAuditData['technicalSeo'],
  };
}

function buildUnverified(lighthouseCompleted: boolean): BrowserAuditUnverifiedCheck[] {
  return unverifiedChecks()
    .filter((check) => !MEASURED_CHECK_IDS.has(check.id))
    .filter((check) => !(lighthouseCompleted && check.id === 'lighthouse.metrics'))
    .map((check) => ({ id: check.id, description: check.description, reason: check.reason }));
}

/**
 * Runs deep browser audits on an explicit, capped list of pages. Pages are never
 * crawled, and each viewport gets its own isolated browser context.
 */
export async function runBrowserAudit(
  options: BrowserAuditOptions,
  dependencies: BrowserAuditDependencies = {},
): Promise<BrowserAuditResult> {
  const settings = normalizeSettings(options);
  const startedAt = new Date().toISOString();
  const gate = new DestinationGate({
    allowPrivateAddresses: settings.allowPrivateAddresses,
    ...(dependencies.dnsLookup !== undefined ? { dnsLookup: dependencies.dnsLookup } : {}),
  });
  const targets = options.targets.slice(0, settings.maxPages);
  const provider = new BrowserProvider(settings, dependencies.launch ?? defaultLaunch);
  const collectors: OptionalCollectors = {
    runAxe: dependencies.runAxe ?? null,
    lighthouse: dependencies.lighthouse ?? null,
  };
  const activeContexts = new Set<BrowserContext>();
  const outcomes: (TargetOutcome | undefined)[] = new Array<TargetOutcome | undefined>(targets.length);
  const onAbort = (): void => {
    for (const context of activeContexts) {
      void context.close().catch(() => undefined);
    }
  };
  options.signal?.addEventListener('abort', onAbort, { once: true });

  let nextIndex = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      if (options.signal?.aborted === true) {
        return;
      }
      const index = nextIndex;
      nextIndex += 1;
      const target = targets[index];
      if (target === undefined) {
        return;
      }
      const outcome = await auditTarget(target.url, settings, gate, provider, activeContexts, options.signal, collectors);
      outcomes[index] = outcome;
      options.onPage?.(outcome.page);
    }
  };

  try {
    await Promise.all(Array.from({ length: Math.min(settings.concurrency, targets.length) }, () => worker()));
  } finally {
    options.signal?.removeEventListener('abort', onAbort);
    await provider.close();
  }

  const resolved: TargetOutcome[] = targets.map((target, index) => outcomes[index]
    ?? { page: cancelledPage(target.url, startedAt), report: null });
  const pages = resolved.map((outcome) => outcome.page);
  const auditedCount = pages.filter((page) => page.status === 'audited').length;
  const cancelled = options.signal?.aborted === true;
  const status: BrowserAuditResult['status'] = cancelled
    ? 'cancelled'
    : auditedCount === 0
      ? 'failed'
      : auditedCount === pages.length
        ? 'completed'
        : 'partial';

  const limitations = [
    'Selected pages only: no crawling, form submission, login, CAPTCHA handling, ad clicks or consent interaction.',
    'Site-wide crawl coverage, robots.txt and sitemaps were not assessed by the browser audit.',
  ];
  if (options.targets.length > targets.length) {
    limitations.push(`Only the first ${settings.maxPages} selected targets were audited (maxPages).`);
  }
  if (settings.blockUnsafeRequests) {
    limitations.push('Private, loopback and non-HTTP destinations were blocked; downloads were disabled.');
  }

  const lighthouseCompleted = resolved.some((outcome) =>
    outcome.page.lighthouse?.some((run) => run.status === 'completed') === true);
  const finishedAt = new Date().toISOString();
  return {
    target: { url: options.targets[0]?.url ?? '' },
    status,
    startedAt,
    finishedAt,
    durationMs: Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt)),
    pages,
    auditData: buildAuditData(resolved, settings.htmlCollectorOptions),
    unverified: buildUnverified(lighthouseCompleted),
    limitations,
  };
}
