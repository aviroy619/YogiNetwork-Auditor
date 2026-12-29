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
import { classifyPage, type PageType } from './page-types.js';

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
  businessConsistency?: BusinessConsistency;
}

export interface BusinessConsistencyDetail {
  status: 'consistent' | 'inconsistent' | 'not enough data';
  pagesCompared: number;
}

export interface BusinessConsistency {
  name: BusinessConsistencyDetail;
  phone: BusinessConsistencyDetail;
  address: BusinessConsistencyDetail;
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

function pageTypes(crawl: { startUrl: string; pages: readonly { url: string; html?: string | null }[] }): Map<string, PageType> {
  return new Map(crawl.pages.map((page) => [page.url, classifyPage({ ...page, start: page.url === crawl.startUrl })]));
}

function pagePriority(url: string): number {
  const type = classifyPage({ url });
  if (type === 'article') return 3;
  if (type === 'other') return 2;
  const prioritySegments = new Set(['contact', 'contact-us', 'about', 'about-us', 'location', 'locations', 'branch', 'branches', 'store', 'stores', 'office', 'offices']);
  const segments = new URL(url).pathname.split('/').filter(Boolean).map((segment) => segment.replace(/\.(?:html?|php)$/i, '').toLowerCase());
  return segments.some((segment) => prioritySegments.has(segment)) ? 0 : 1;
}

function consistencyDetail(pages: readonly { businessName?: string | null; phones?: readonly string[] | null; address?: unknown }[], field: 'name' | 'phone' | 'address', inconsistent: boolean): BusinessConsistencyDetail {
  const pagesCompared = pages.filter((page) => field === 'name' ? Boolean(page.businessName?.trim()) : field === 'phone' ? Boolean(page.phones?.length) : page.address !== undefined && page.address !== null).length;
  return { pagesCompared, status: pagesCompared < 2 ? 'not enough data' : inconsistent ? 'inconsistent' : 'consistent' };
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
  const localWasSelected = categories.includes('local-seo');
  const onlyLocal = categories.length === 1 && localWasSelected;
  if (!options.browser && categories.length === 1 && categories[0] === 'accessibility') {
    throw new Error('Accessibility checks need --browser.');
  }

  const maxPages = options.maxPages ?? 25;
  const site = options.site ?? true;
  const crawler = new Crawler({ transport: options.transport, dnsLookup: options.dnsLookup });
  const crawl = await crawler.crawl(url, {
    mode: site ? 'site' : 'single',
    maxPages,
    concurrency: 1,
    signal: options.signal,
    onProgress: options.onProgress,
    prioritize: pagePriority,
    shouldEnqueue: onlyLocal ? (candidate) => classifyPage({ url: candidate }) === 'business' : undefined,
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
  const types = pageTypes(crawl);
  const businessUrls = new Set(crawl.pages
    .filter((page) => types.get(page.url) === 'business')
    .flatMap((page) => [page.url, page.finalUrl]));
  const localPages = crawlData.localSeo.pages.filter((page) => businessUrls.has(page.url));
  const articleOrOther = crawl.pages.filter((page) => types.get(page.url) !== 'business').length;
  const filteredLocalSeo = { ...crawlData.localSeo, pages: localPages };
  let data: Record<string, unknown> = { ...crawlData };
  if (localWasSelected) {
    data.localSeo = filteredLocalSeo;
    const businessLabel = localPages.length === 1 ? 'business page' : 'business pages';
    limitations.push(`Local business checks used ${localPages.length} ${businessLabel}; ${articleOrOther} other pages were left out.`);
  }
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
        localSeo: filteredLocalSeo,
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
  const engine = createEngine();
  const ruleIds = engine.registry.list()
    .filter((rule) => selectedCategories.includes(rule.category as AuditCategory)
      || (localWasSelected && rule.id.startsWith('local-seo.')))
    .map((rule) => rule.id);
  const report = await engine.run({
    target: { url },
    data,
    options: { ruleIds },
  });
  if (!localWasSelected || localPages.length <= 1) {
    return { report, limitations, pagesAudited };
  }
  const hasFinding = (id: string): boolean => report.findings.some((finding) => finding.ruleId === id);
  const businessConsistency: BusinessConsistency = {
    name: consistencyDetail(localPages, 'name', hasFinding('local-seo.inconsistent-business-name')),
    phone: consistencyDetail(localPages, 'phone', hasFinding('local-seo.inconsistent-business-phone')),
    address: consistencyDetail(localPages, 'address', hasFinding('local-seo.inconsistent-business-address')),
  };
  return { report, limitations, pagesAudited, businessConsistency };
}
