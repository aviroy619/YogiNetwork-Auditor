import { Crawler, type DnsLookup, type HttpTransport } from '@yoginetwork/crawler';
import { collectHtmlEvidence } from '@yoginetwork/collector-html';
import { AuditEngine } from '@yoginetwork/core';
import { createAccessibilityEngine } from '@yoginetwork/rules-accessibility';
import { createConversionEngine } from '@yoginetwork/rules-conversion';
import { createLocalSeoEngine } from '@yoginetwork/rules-local-seo';
import { createPerformanceEngine } from '@yoginetwork/rules-performance';
import { createSchemaEngine } from '@yoginetwork/rules-schema';
import { createTechnicalSeoEngine } from '@yoginetwork/rules-technical-seo';
import { createTrackingEngine } from '@yoginetwork/rules-tracking';
import type { AuditCategory } from '@yoginetwork/contracts';
import type { AuditReport } from '@yoginetwork/contracts';

export type { AuditCategory };

export interface AuditOptions {
  site?: boolean;
  maxPages?: number;
  browser?: boolean;
  categories?: readonly AuditCategory[];
  signal?: AbortSignal;
  transport?: HttpTransport;
  dnsLookup?: DnsLookup;
  onProgress?: (event: unknown) => void;
}

export interface AuditResult {
  report: AuditReport;
  limitations: string[];
  pagesAudited: number;
}

function createEngine(): AuditEngine {
  const engine = new AuditEngine();
  const factories = [
    createLocalSeoEngine,
    createTechnicalSeoEngine,
    createSchemaEngine,
    createPerformanceEngine,
    createAccessibilityEngine,
    createTrackingEngine,
    createConversionEngine,
  ];

  for (const factory of factories) {
    engine.registerAll(factory().registry.list());
  }
  return engine;
}

function isSuccessful(status: string): boolean {
  return status === 'ok' || status === 'redirected';
}

function requestedCategories(categories: readonly AuditCategory[] | undefined): AuditCategory[] {
  const all: AuditCategory[] = [
    'local-seo',
    'technical-seo',
    'structured-data',
    'performance',
    'accessibility',
    'analytics',
    'conversion',
  ];
  return categories === undefined || categories.length === 0 ? all : [...categories];
}

function isAxeFailure(page: { viewports: readonly { axe?: { status?: string } }[] }): boolean {
  return page.viewports.some((viewport) => viewport.axe?.status === 'failed');
}

function browserError(error: unknown): Error | null {
  if (!(error instanceof Error)) {
    return null;
  }
  if (/browser executable|executable doesn't exist|executable path/i.test(error.message)) {
    return new Error(`${error.message} Run: npx playwright install chromium`);
  }
  const code = (error as Error & { code?: string }).code;
  if (code === 'ERR_MODULE_NOT_FOUND') {
    return new Error('Playwright is required for --browser. Run: npm install -D playwright && npx playwright install chromium');
  }
  return null;
}

export async function auditSite(url: string, options: AuditOptions = {}): Promise<AuditResult> {
  const categories = requestedCategories(options.categories);
  if (!options.browser && categories.length === 1 && categories[0] === 'accessibility') {
    throw new Error('Accessibility checks need --browser.');
  }

  const maxPages = options.maxPages ?? 100;
  const crawler = new Crawler({ transport: options.transport, dnsLookup: options.dnsLookup });
  const crawl = await crawler.crawl(url, {
    mode: options.site ? 'site' : 'single',
    maxPages,
    signal: options.signal,
    onProgress: options.onProgress,
  });

  if (crawl.status === 'cancelled' || options.signal?.aborted) {
    throw new Error('Audit cancelled.');
  }

  const firstPage = crawl.pages[0];
  if (!crawl.pages.some((page) => isSuccessful(page.status))) {
    throw new Error(`Crawl failed: first page status ${firstPage?.status ?? 'unknown'}${firstPage?.error ? `: ${firstPage.error}` : ''}`);
  }

  const failedPages = crawl.pages.filter((page) => !isSuccessful(page.status)).length;
  const limitations: string[] = [];
  if (crawl.coverage.maxPagesReached) {
    limitations.push(`Stopped at the ${maxPages}-page limit. More pages were found. Raise --max-pages to audit them.`);
  }
  if (failedPages > 0) {
    limitations.push(`${failedPages} of ${crawl.pages.length} pages could not be fetched.`);
  }
  if (crawl.status === 'partial' && !crawl.coverage.maxPagesReached && crawl.completionReasons.length > 0) {
    limitations.push(...crawl.completionReasons);
  }
  if (!options.browser) {
    limitations.push('Accessibility and measured performance were not checked. Use --browser.');
  }

  const crawlData = collectHtmlEvidence(crawl).auditData;
  let data: Record<string, unknown> = { ...crawlData };
  let pagesAudited = crawl.pages.filter((page) => isSuccessful(page.status)).length;

  if (options.browser) {
    try {
      const browser = await import('@yoginetwork/browser');
      const { runAxeOnPage } = await import('@yoginetwork/axe/node');
      const targets = browser.selectBrowserAuditTargets(crawl, { maxPages: Math.min(maxPages, 5) });
      const rendered = await browser.runBrowserAudit(
        { targets, maxPages: targets.length, axe: { enabled: true }, signal: options.signal },
        { runAxe: runAxeOnPage },
      );
      if (rendered.status === 'cancelled' || options.signal?.aborted) {
        throw new Error('Audit cancelled.');
      }
      if (rendered.auditData === null) {
        throw new Error(`Browser audit returned no data: ${rendered.pages[0]?.error ?? 'unknown error'}`);
      }

      data = {
        technicalSeo: crawlData.technicalSeo,
        localSeo: crawlData.localSeo,
        schema: crawlData.schema,
        conversion: rendered.auditData.conversion,
        tracking: rendered.auditData.tracking,
        performance: rendered.auditData.performance,
        accessibility: {
          pages: rendered.pages
            .filter((page) => page.status === 'audited')
            .map((page) => ({ url: page.finalUrl, axe: page.viewports[0]?.axe?.results ?? null })),
        },
      };
      pagesAudited = rendered.pages.filter((page) => page.status === 'audited').length;
      limitations.push(`Rendered ${pagesAudited} of ${crawl.pages.length} crawled pages.`);
      for (const page of rendered.pages.filter(isAxeFailure)) {
        limitations.push(`Accessibility failed for ${page.finalUrl || page.url}.`);
      }
      limitations.push(...rendered.limitations);
    } catch (error) {
      if (error instanceof Error && error.message === 'Audit cancelled.') {
        throw error;
      }
      throw browserError(error) ?? error;
    }
  }

  const selectedCategories = options.browser
    ? categories
    : categories.filter((category) => category !== 'accessibility');
  const report = await createEngine().run({
    target: { url },
    data,
    options: { categories: selectedCategories },
  });
  return { report, limitations, pagesAudited };
}
