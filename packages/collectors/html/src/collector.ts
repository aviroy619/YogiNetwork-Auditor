import type { CrawlPage, CrawlReport } from '@yoginetwork/crawler';
import type { ConversionData } from '@yoginetwork/rules-conversion';
import type { LocalSeoBusiness, LocalSeoData } from '@yoginetwork/rules-local-seo';
import type { SchemaData } from '@yoginetwork/rules-schema';
import type { TrackingData } from '@yoginetwork/rules-tracking';
import type { PerformanceData } from '@yoginetwork/rules-performance';
import type { TechnicalSeoData } from '@yoginetwork/rules-technical-seo';
import type {
  CollectorAuditData,
  HtmlCollectorOptions,
  HtmlEvidenceDataset,
  HtmlPageEvidence,
  HtmlSiteEvidence,
  PageLimitation,
  UnverifiedCheck,
} from './types.js';
import { EXTRACTOR_NAME, compareKey, extractPage } from './extract.js';
import { aggregateEvidence } from './aggregate.js';
import { uniqueStrings } from './text.js';

const DEFAULT_VERSION = '0.1.0';
const DEFAULT_MAIN_SELECTORS = ['main', '[role="main"]', 'article', '#content', '.content'] as const;
const DEFAULT_MIN_WORDS_FOR_HASH = 20;

/** Checks that static HTML cannot verify; reported instead of guessed. */
export function unverifiedChecks(): UnverifiedCheck[] {
  return [
    {
      id: 'browser.visibility',
      description: 'Element visibility, CTA dominance and above-the-fold placement.',
      requiredSource: 'browser',
      reason: 'Static HTML does not expose computed styles or viewport geometry.',
    },
    {
      id: 'browser.popups',
      description: 'Cookie banners, modals and sticky overlays covering content or controls.',
      requiredSource: 'browser',
      reason: 'Overlays are rendered and positioned by CSS/JavaScript, not visible in markup.',
    },
    {
      id: 'browser.layout',
      description: 'Horizontal overflow, touch-target size and overlapping interactive elements.',
      requiredSource: 'browser',
      reason: 'Layout requires a rendering engine with a viewport.',
    },
    {
      id: 'browser.analytics-firing',
      description: 'Whether tracking tags load and fire, and which requests they send.',
      requiredSource: 'browser',
      reason: 'HTML only proves a tag is installed, never that it executed.',
    },
    {
      id: 'browser.consent',
      description: 'Consent interface behaviour and tracking before/after consent.',
      requiredSource: 'browser',
      reason: 'Consent state and request gating are runtime behaviour.',
    },
    {
      id: 'browser.network',
      description: 'Subresource status codes, transfer sizes, fonts and request waterfalls.',
      requiredSource: 'browser',
      reason: 'The crawler fetches HTML only; other resources were not requested.',
    },
    {
      id: 'browser.rendered-content',
      description: 'Content injected by JavaScript after load.',
      requiredSource: 'browser',
      reason: 'The collector does not execute JavaScript.',
    },
    {
      id: 'lighthouse.metrics',
      description: 'LCP, CLS, TBT, FCP, Speed Index and main-thread work.',
      requiredSource: 'lighthouse',
      reason: 'Lab metrics require a local Lighthouse run.',
    },
    {
      id: 'field.inp',
      description: 'Interaction to Next Paint p75 with sample counts.',
      requiredSource: 'field-data',
      reason: 'Field data is not available from a single crawl.',
    },
  ];
}

function buildPageIndex(pages: readonly CrawlPage[]): Map<string, CrawlPage> {
  const map = new Map<string, CrawlPage>();
  for (const page of pages) {
    map.set(compareKey(page.url), page);
    map.set(compareKey(page.finalUrl), page);
  }
  return map;
}

function aggregateBusinessContact(pages: readonly HtmlPageEvidence[]): ConversionData['businessContact'] {
  const phones = uniqueStrings(pages.flatMap((page) => page.details.contact.telephones));
  const emails = uniqueStrings(pages.flatMap((page) => page.details.contact.emails));
  const address = pages
    .map((page) => page.conversion.contact?.address ?? null)
    .find((value): value is string => value !== null && value.trim() !== '') ?? null;
  return { phones, emails, address };
}

function buildSiteEvidence(
  siteTechnical: HtmlEvidenceDataset['site']['technicalSeo'],
  pages: readonly HtmlPageEvidence[],
  options: HtmlCollectorOptions,
): HtmlSiteEvidence {
  const contactFormPageUrl = pages.find((page) => page.details.contact.hasContactForm)?.url ?? null;
  const business: LocalSeoBusiness | null = options.business ?? null;
  return {
    technicalSeo: siteTechnical,
    schemaOrganizationExpected: options.schemaOrganizationExpected ?? null,
    schemaBreadcrumbsExpected: options.schemaBreadcrumbsExpected ?? null,
    business,
    conversion: {
      businessContact: aggregateBusinessContact(pages),
      contactFormPageUrl,
    },
    tracking: {
      expectations: options.trackingExpectations ?? null,
      providers: options.trackingProviders ?? null,
    },
  };
}

function buildAuditData(
  pages: readonly HtmlPageEvidence[],
  site: HtmlSiteEvidence,
): CollectorAuditData {
  const technicalSeo: TechnicalSeoData = {
    pages: pages.map((page) => page.technicalSeo),
    site: site.technicalSeo,
  };
  const localSeo: LocalSeoData = {
    business: site.business,
    pages: pages.map((page) => page.localSeo),
  };
  const conversion: ConversionData = {
    pages: pages.map((page) => page.conversion),
    businessContact: site.conversion.businessContact,
    contactFormPageUrl: site.conversion.contactFormPageUrl,
  };
  const schema: SchemaData = {
    pages: pages.map((page) => page.schema),
    site: {
      organizationExpected: site.schemaOrganizationExpected,
      breadcrumbsExpected: site.schemaBreadcrumbsExpected,
    },
  };
  const tracking: TrackingData = {
    pages: pages.map((page) => page.tracking),
    expectations: site.tracking.expectations,
    providers: site.tracking.providers,
  };
  const performance: PerformanceData = {
    pages: pages.map((page) => page.performance),
  };
  return { technicalSeo, localSeo, conversion, schema, tracking, performance };
}

function dedupeLimitations(limitations: readonly PageLimitation[]): PageLimitation[] {
  const seen = new Set<string>();
  const out: PageLimitation[] = [];
  for (const limitation of limitations) {
    const key = `${limitation.code}:${limitation.message}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(limitation);
  }
  return out;
}

/**
 * Converts an existing crawl report into normalized static-HTML evidence for the
 * audit rules. No page is fetched again and no audit decision is made here.
 */
export function collectHtmlEvidence(
  report: CrawlReport,
  options: HtmlCollectorOptions = {},
): HtmlEvidenceDataset {
  const version = options.extractorVersion ?? DEFAULT_VERSION;
  const pagesByKey = buildPageIndex(report.pages);
  const pages = report.pages.map((page) => extractPage(page, {
    capturedAt: report.finishedAt,
    extractorVersion: version,
    mainContentSelectors: options.mainContentSelectors ?? DEFAULT_MAIN_SELECTORS,
    minWordsForContentHash: options.minWordsForContentHash ?? DEFAULT_MIN_WORDS_FOR_HASH,
    pagesByKey,
  }));

  const aggregated = aggregateEvidence(report, pages);
  const site = buildSiteEvidence(aggregated.siteTechnical, pages, options);
  const startPage = pages.find((page) => compareKey(page.url) === compareKey(report.startUrl));
  const limitations = dedupeLimitations([
    ...pages.flatMap((page) => page.limitations),
    ...aggregated.limitations,
  ]);

  return {
    target: {
      url: report.startUrl,
      finalUrl: startPage?.finalUrl ?? pages[0]?.finalUrl ?? null,
    },
    extractor: `${EXTRACTOR_NAME}@${version}`,
    collectedAt: report.finishedAt,
    crawl: {
      status: report.status,
      completionReasons: report.completionReasons,
      coverage: report.coverage,
      robots: report.robots,
      sitemaps: report.sitemaps,
    },
    pages,
    site,
    aggregation: aggregated.aggregation,
    limitations,
    unverified: unverifiedChecks(),
    auditData: buildAuditData(pages, site),
  };
}
