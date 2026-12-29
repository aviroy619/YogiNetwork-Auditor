import { AuditEngine } from '@yoginetwork/core';
import type { AuditReport } from '@yoginetwork/contracts';
import { collectHtmlEvidence } from '@yoginetwork/collector-html';
import { createAccessibilityEngine, type AxeResultsEvidence } from '@yoginetwork/rules-accessibility';
import { createLocalSeoEngine, extractLocalBusinessNodes, type LocalSeoPage } from '@yoginetwork/rules-local-seo';
import { countUnreadableCacheHeaders, createPerformanceEngine } from '@yoginetwork/rules-performance';
import { createSchemaEngine, type SchemaEntity, type SchemaSyntaxError } from '@yoginetwork/rules-schema';
import { createTechnicalSeoEngine } from '@yoginetwork/rules-technical-seo';
import { createTrackingEngine, type TrackingTagEvidence } from '@yoginetwork/rules-tracking';
import { buildPagePerformance, createRenderedPageReport, type PageCapture } from './page-capture.js';
import { invalidEmailLinkRule } from './email-link-rule.js';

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
  // These rules assume a site-wide crawl or a mandatory business profile. Neither
  // assumption is valid for an arbitrary active tab. Keep the shared rules intact.
  const sitewideLocalRules = new Set([
    'local-seo.missing-business-name',
    'local-seo.missing-business-address',
    'local-seo.missing-business-phone',
    'local-seo.missing-contact-page',
    'local-seo.missing-localbusiness-schema',
    'local-seo.incomplete-localbusiness-schema',
    'local-seo.missing-opening-hours',
    'local-seo.missing-maps-link',
    'local-seo.missing-trust-signals',
    'local-seo.missing-location-terms',
  ]);
  const factories = [
    createTechnicalSeoEngine,
    createSchemaEngine,
    createTrackingEngine,
    createPerformanceEngine,
    createAccessibilityEngine,
  ];
  engine.registerAll(createLocalSeoEngine().registry.list().filter((rule) => !sitewideLocalRules.has(rule.id)));
  engine.register(invalidEmailLinkRule);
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
  schemaEntities: readonly SchemaEntity[];
  schemaSyntaxErrors: readonly SchemaSyntaxError[];
  /** Tracking tags detected in the page HTML. */
  trackingTags: readonly TrackingTagEvidence[];
  /** Static resources whose Cache-Control could not be checked because headers were not readable. */
  cacheHeadersUnavailable: number;
}

function hasBusinessDetails(page: LocalSeoPage): boolean {
  const name = page.businessName?.trim() ?? '';
  const phones = page.phones ?? [];
  const address = page.address !== undefined && page.address !== null;
  return extractLocalBusinessNodes(page.jsonLd ?? []).length > 0 ||
    (name !== '' && (phones.length > 0 || address)) || (address && phones.length > 0);
}

/** Runs the page-scoped rules and reports whether local-business checks applied to this page. */
export async function runPageAuditDetailed(input: PageAuditInput): Promise<PageAuditResult> {
  const url = input.capture.url;
  const html = collectHtmlEvidence(createRenderedPageReport(input.capture)).auditData;
  const performancePage = buildPagePerformance(input.capture);
  const data: Record<string, unknown> = {
    ...html,
    performance: { ...html.performance, pages: [performancePage] },
    accessibility: { pages: [{ url, axe: input.axe }] },
  };
  const report = await createPageEngine().run({ target: { url }, data, options: {} });
  return {
    report,
    localBusinessApplicable: html.localSeo.pages.some(hasBusinessDetails),
    schemaEntities: html.schema.pages[0]?.entities ?? [],
    schemaSyntaxErrors: html.schema.pages[0]?.syntaxErrors ?? [],
    trackingTags: html.tracking.pages[0]?.tags ?? [],
    cacheHeadersUnavailable: countUnreadableCacheHeaders(performancePage.resources),
  };
}

export async function runPageAudit(input: PageAuditInput): Promise<AuditReport> {
  return (await runPageAuditDetailed(input)).report;
}
