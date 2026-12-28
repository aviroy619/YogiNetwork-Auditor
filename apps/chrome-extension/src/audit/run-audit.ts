import { AuditEngine } from '@yoginetwork/core';
import type { AuditReport } from '@yoginetwork/contracts';
import { collectHtmlEvidence } from '@yoginetwork/collector-html';
import { createAccessibilityEngine, type AxeResultsEvidence } from '@yoginetwork/rules-accessibility';
import { createLocalSeoEngine, type LocalSeoPage } from '@yoginetwork/rules-local-seo';
import { createPerformanceEngine } from '@yoginetwork/rules-performance';
import { createSchemaEngine } from '@yoginetwork/rules-schema';
import { createTechnicalSeoEngine } from '@yoginetwork/rules-technical-seo';
import { createTrackingEngine } from '@yoginetwork/rules-tracking';
import { buildPagePerformance, createRenderedPageReport, type PageCapture } from './page-capture.js';

export interface PageAuditInput {
  capture: PageCapture;
  /** Normalized axe-core results, or null when axe could not run on the page. */
  axe: AxeResultsEvidence | null;
}

/**
 * Page-scoped engine: local business, technical SEO, structured data, tracking, performance and accessibility.
 * Site-wide rules are not registered because the extension only sees one page. The local-SEO
 * consistency rules compare observations between pages; with one page they should report nothing.
 */
function createPageEngine(): AuditEngine {
  const engine = new AuditEngine();
  const factories = [
    createLocalSeoEngine,
    createTechnicalSeoEngine,
    createSchemaEngine,
    createTrackingEngine,
    createPerformanceEngine,
    createAccessibilityEngine,
  ];
  for (const factory of factories) {
    engine.registerAll(factory().registry.list());
  }
  return engine;
}

/**
 * Runs the page-scoped rules on one rendered page. Pure: no Chrome APIs, so it is testable with
 * captured data. A rule that fails is reported by the engine; the other rules still run.
 */
export interface PageAuditResult {
  report: AuditReport;
  /** True when the page shows a business name, address or phone, so local-business checks had data to judge. */
  localBusinessApplicable: boolean;
}

function hasBusinessDetails(page: LocalSeoPage): boolean {
  const name = page.businessName?.trim() ?? '';
  const phones = page.phones ?? [];
  return name !== '' || phones.length > 0 || (page.address !== undefined && page.address !== null);
}

/** Runs the page-scoped rules and reports whether local-business checks applied to this page. */
export async function runPageAuditDetailed(input: PageAuditInput): Promise<PageAuditResult> {
  const url = input.capture.url;
  const html = collectHtmlEvidence(createRenderedPageReport(input.capture)).auditData;
  const data: Record<string, unknown> = {
    ...html,
    performance: { ...html.performance, pages: [buildPagePerformance(input.capture)] },
    accessibility: { pages: [{ url, axe: input.axe }] },
  };
  const report = await createPageEngine().run({ target: { url }, data, options: {} });
  return {
    report,
    localBusinessApplicable: html.localSeo.pages.some(hasBusinessDetails),
  };
}

export async function runPageAudit(input: PageAuditInput): Promise<AuditReport> {
  return (await runPageAuditDetailed(input)).report;
}
