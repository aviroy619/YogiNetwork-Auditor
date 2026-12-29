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
import type { AuditReport } from '@yoginetwork/contracts';

export type AuditCategory = 'local-seo' | 'technical-seo' | 'structured-data' | 'performance' | 'accessibility' | 'analytics' | 'conversion';
export interface AuditOptions { site?: boolean; maxPages?: number; browser?: boolean; categories?: readonly AuditCategory[]; signal?: AbortSignal; transport?: HttpTransport; dnsLookup?: DnsLookup; onProgress?: (event: unknown) => void; }
export interface AuditResult { report: AuditReport; limitations: string[]; }

function engineFor(): AuditEngine {
  const engine = new AuditEngine();
  for (const factory of [createLocalSeoEngine, createTechnicalSeoEngine, createSchemaEngine, createPerformanceEngine, createAccessibilityEngine, createTrackingEngine, createConversionEngine]) engine.registerAll(factory().registry.list());
  return engine;
}

const successful = (status: string): boolean => status === 'ok' || status === 'redirected';

export async function auditSite(url: string, options: AuditOptions = {}): Promise<AuditResult> {
  if (!options.browser && options.categories?.length === 1 && options.categories[0] === 'accessibility') throw new Error('Accessibility checks need --browser.');
  const maxPages = options.maxPages ?? 100;
  const crawl = await new Crawler({ transport: options.transport, dnsLookup: options.dnsLookup }).crawl(url, { mode: options.site ? 'site' : 'single', maxPages, signal: options.signal, onProgress: options.onProgress });
  const first = crawl.pages[0];
  if (!crawl.pages.some((page) => successful(page.status))) throw new Error(`Crawl failed: first page status ${first?.status ?? 'unknown'}${first?.error ? `: ${first.error}` : ''}`);
  const failed = crawl.pages.filter((page) => !successful(page.status)).length;
  const limitations: string[] = failed || crawl.status === 'partial' ? [`Crawl was partial: ${crawl.pages.length - failed} of ${crawl.pages.length} pages succeeded.`] : [];
  const crawlData = collectHtmlEvidence(crawl).auditData;
  let data: Record<string, unknown> = { technicalSeo: crawlData.technicalSeo, localSeo: crawlData.localSeo, schema: crawlData.schema };
  if (options.browser) {
    try {
      const browser = await import('@yoginetwork/browser');
      const { runAxeOnPage } = await import('@yoginetwork/axe/node');
      const targets = browser.selectBrowserAuditTargets(crawl, { maxPages: Math.min(maxPages, 5) });
      const rendered = await browser.runBrowserAudit({ targets, maxPages: targets.length, axe: { enabled: true }, signal: options.signal }, { runAxe: runAxeOnPage });
      if (rendered.auditData === null) throw new Error(`Browser audit returned no data: ${rendered.pages[0]?.error ?? 'unknown error'}`);
      data = { ...data, conversion: rendered.auditData.conversion, tracking: rendered.auditData.tracking, performance: rendered.auditData.performance, accessibility: { pages: rendered.pages.map((page) => ({ status: 'audited', url: page.finalUrl, axe: page.viewports[0]?.axe?.results ?? null })) } };
      limitations.push(`Rendered ${rendered.pages.filter((page) => page.status === 'audited').length} of ${crawl.pages.length} crawled pages.`);
      for (const page of rendered.pages.filter((entry) => entry.viewports.some((viewport) => viewport.axe?.status === 'failed'))) limitations.push(`Accessibility failed for ${page.finalUrl || page.url}.`);
      limitations.push(...rendered.limitations);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/playwright|ERR_MODULE_NOT_FOUND/i.test(message)) throw new Error('Playwright is required for --browser. Run: npm install -D playwright && npx playwright install chromium');
      if (/browser executable|executable doesn't exist|chromium/i.test(message)) throw new Error(`${message} Run: npx playwright install chromium`);
      throw error;
    }
  }
  const selected = options.browser ? options.categories : options.categories?.filter((category) => category !== 'accessibility');
  return { report: await engineFor().run({ target: { url }, data, options: { categories: selected } }), limitations };
}
