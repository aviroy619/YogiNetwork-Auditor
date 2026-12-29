import { Crawler } from '@yoginetwork/crawler';
import { collectHtmlEvidence } from '@yoginetwork/collector-html';
import { AuditEngine } from '@yoginetwork/core';
import { createAccessibilityEngine } from '@yoginetwork/rules-accessibility';
import { createConversionEngine } from '@yoginetwork/rules-conversion';
import { createLocalSeoEngine } from '@yoginetwork/rules-local-seo';
import { createPerformanceEngine } from '@yoginetwork/rules-performance';
import { createSchemaEngine } from '@yoginetwork/rules-schema';
import { createTechnicalSeoEngine } from '@yoginetwork/rules-technical-seo';
import { createTrackingEngine } from '@yoginetwork/rules-tracking';

export type AuditCategory = 'local-seo' | 'technical-seo' | 'structured-data' | 'performance' | 'accessibility' | 'analytics' | 'conversion';
export interface AuditOptions { site?: boolean; maxPages?: number; browser?: boolean; categories?: readonly AuditCategory[]; signal?: AbortSignal; transport?: unknown; dnsLookup?: unknown; onProgress?: (event: unknown) => void; }
export interface AuditResult { report: any; limitations: string[]; }

function engineFor(): AuditEngine {
  const engine = new AuditEngine();
  for (const factory of [createLocalSeoEngine, createTechnicalSeoEngine, createSchemaEngine, createPerformanceEngine, createAccessibilityEngine, createTrackingEngine, createConversionEngine]) engine.registerAll(factory().registry.list());
  return engine;
}

export async function auditSite(url: string, options: AuditOptions = {}): Promise<AuditResult> {
  const crawler = new Crawler({ transport: options.transport as any, dnsLookup: options.dnsLookup as any });
  const crawl = await crawler.crawl(url, { mode: options.site ? 'site' : 'single', maxPages: options.maxPages ?? 100, signal: options.signal, onProgress: options.onProgress as any } as any);
  const collected: any = collectHtmlEvidence(crawl);
  let data: any = collected.auditData;
  const limitations = options.browser ? [] : ['Accessibility and measured performance were not checked.'];
  if (options.browser) {
    try {
      const browser = await import('@yoginetwork/browser');
      const { runAxeOnPage } = await import('@yoginetwork/axe/node');
      const targets = browser.selectBrowserAuditTargets(crawl, { maxPages: options.maxPages ?? 5 });
      const rendered: any = await browser.runBrowserAudit(crawl, { targets, axe: { enabled: true }, dependencies: { runAxe: runAxeOnPage } } as any);
      data = { ...data, ...(rendered.auditData ?? {}) };
      limitations.push(`Browser audit completed for ${targets.length} page${targets.length === 1 ? '' : 's'}.`);
    } catch (error) {
      if (String((error as any)?.message).includes('playwright') || (error as any)?.code === 'ERR_MODULE_NOT_FOUND') throw new Error('Playwright is required for --browser. Install it with: npm install -D playwright');
      throw error;
    }
  }
  const report = await engineFor().run({ target: { url }, data } as any);
  return { report, limitations };
}

export { parseArguments, runCli } from './cli.js';
