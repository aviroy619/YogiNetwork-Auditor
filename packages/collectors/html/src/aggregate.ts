import type { CrawlReport } from '@yoginetwork/crawler';
import type { SitemapEvidence, SiteEvidence } from '@yoginetwork/rules-technical-seo';
import type { HtmlPageEvidence, CrossPageAggregation, CanonicalRelation, DuplicateGroup, SitemapAggregationEvidence } from './types.js';
import { formatAddressValue, normalizeAddress, phoneKey, stripLegalSuffix } from '@yoginetwork/rules-local-seo';
import { compareKey } from './extract.js';
import { isBlank, normalizeComparable, normalizeWhitespace, uniqueStrings } from './text.js';

export interface CoverageAssessment {
  sufficient: boolean;
  coverageRatio: number;
  pagesDiscovered: number;
  pagesAudited: number;
  reason: string;
}

export function assessCoverage(report: CrawlReport): CoverageAssessment {
  const discovered = report.coverage.discovered;
  const audited = report.pages.filter((page) => page.status === 'ok' || page.status === 'redirected').length;
  const ratio = discovered > 0 ? audited / discovered : 0;
  const reasons: string[] = [];
  if (report.status !== 'completed') {
    reasons.push(`crawl ${report.status}`);
  }
  if (report.coverage.maxPagesReached) {
    reasons.push('max-pages limit reached');
  }
  if (report.coverage.maxDepthReached) {
    reasons.push('max-depth limit reached');
  }
  if (ratio < 0.9) {
    reasons.push(`audited ${audited} of ${discovered} discovered URLs`);
  }
  return {
    sufficient: reasons.length === 0,
    coverageRatio: Number(ratio.toFixed(3)),
    pagesDiscovered: discovered,
    pagesAudited: audited,
    reason: reasons.length === 0 ? 'crawl completed within limits' : reasons.join('; '),
  };
}

function buildPageIndex(pages: readonly HtmlPageEvidence[]): Map<string, HtmlPageEvidence> {
  const map = new Map<string, HtmlPageEvidence>();
  for (const page of pages) {
    map.set(compareKey(page.url), page);
    map.set(compareKey(page.finalUrl), page);
  }
  return map;
}

function duplicateGroups(pages: readonly HtmlPageEvidence[], read: (page: HtmlPageEvidence) => string | null): DuplicateGroup[] {
  const groups = new Map<string, { value: string; pages: string[] }>();
  for (const page of pages) {
    const raw = read(page);
    if (raw === null || isBlank(raw)) {
      continue;
    }
    const key = normalizeComparable(raw);
    if (key === '') {
      continue;
    }
    const existing = groups.get(key);
    if (existing === undefined) {
      groups.set(key, { value: normalizeWhitespace(raw), pages: [page.url] });
    } else {
      existing.pages.push(page.url);
    }
  }
  return [...groups.entries()]
    .filter(([, group]) => group.pages.length > 1)
    .map(([normalized, group]) => ({
      value: group.value,
      normalized,
      pages: group.pages,
      confidence: 'high' as const,
    }));
}

interface GraphBuild {
  edges: Map<string, Map<string, Set<string>>>;
  inbound: Map<string, Set<string>>;
}

function buildGraph(pages: readonly HtmlPageEvidence[]): GraphBuild {
  const edges = new Map<string, Map<string, Set<string>>>();
  const inbound = new Map<string, Set<string>>();
  for (const page of pages) {
    const from = compareKey(page.url);
    for (const link of page.details.links) {
      if (!link.internal || link.resolvedUrl === null || !/^https?:/i.test(link.resolvedUrl)) {
        continue;
      }
      // Self-links do not make a page reachable.
      const to = compareKey(link.resolvedUrl);
      if (to === from) {
        continue;
      }
      const outgoing = edges.get(from) ?? new Map<string, Set<string>>();
      const anchors = outgoing.get(to) ?? new Set<string>();
      if (link.text !== '') {
        anchors.add(link.text.slice(0, 120));
      }
      outgoing.set(to, anchors);
      edges.set(from, outgoing);
      const sources = inbound.get(to) ?? new Set<string>();
      sources.add(from);
      inbound.set(to, sources);
    }
  }
  return { edges, inbound };
}

function sitemapAggregation(report: CrawlReport, pages: readonly HtmlPageEvidence[]): {
  aggregation: SitemapAggregationEvidence;
  evidence: SitemapEvidence | null;
  listedKeys: Set<string>;
} {
  const urlsets = report.sitemaps.filter((sitemap) => sitemap.type === 'urlset');
  const locations = uniqueStrings(urlsets.flatMap((sitemap) => sitemap.locations ?? []));
  if (locations.length === 0) {
    return {
      aggregation: {
        reported: false,
        urlsetCount: urlsets.length,
        entries: [],
        crawledNotListed: [],
        listedNotCrawled: [],
      },
      evidence: null,
      listedKeys: new Set<string>(),
    };
  }
  const index = buildPageIndex(pages);
  const listedKeys = new Set(locations.map((url) => compareKey(url)));
  const entries = locations.map((url) => {
    const matched = index.get(compareKey(url));
    return {
      url,
      statusCode: matched?.technicalSeo.statusCode ?? null,
      noindex: matched?.technicalSeo.robots?.noindex ?? null,
      canonicalUrl: matched?.technicalSeo.canonical ?? null,
    };
  });
  const crawledNotListed = pages
    .filter((page) => !listedKeys.has(compareKey(page.url)) && !listedKeys.has(compareKey(page.finalUrl)))
    .map((page) => page.url);
  const listedNotCrawled = locations.filter((url) => index.get(compareKey(url)) === undefined);
  return {
    aggregation: {
      reported: true,
      urlsetCount: urlsets.length,
      entries,
      crawledNotListed,
      listedNotCrawled,
    },
    evidence: {
      url: urlsets[0]?.url ?? null,
      fetched: true,
      statusCode: null,
      urls: entries,
    },
    listedKeys,
  };
}

function canonicalRelations(
  pages: readonly HtmlPageEvidence[],
  index: ReadonlyMap<string, HtmlPageEvidence>,
  listedKeys: ReadonlySet<string>,
): CrossPageAggregation['canonicals'] {
  const relations: CanonicalRelation[] = [];
  for (const page of pages) {
    const canonical = page.technicalSeo.canonical;
    if (typeof canonical !== 'string' || isBlank(canonical)) {
      continue;
    }
    let resolved: string | null = null;
    try {
      resolved = new URL(canonical, page.finalUrl).toString();
    } catch {
      resolved = null;
    }
    const target = resolved === null ? undefined : index.get(compareKey(resolved));
    const key = compareKey(resolved ?? canonical);
    const pageListed = listedKeys.has(compareKey(page.url)) || listedKeys.has(compareKey(page.finalUrl));
    const sitemapListed = listedKeys.has(key);
    const chain: string[] = [page.finalUrl];
    const visited = new Set<string>([compareKey(page.finalUrl)]);
    let current = page;
    let inCycle = false;
    for (let depth = 0; depth < 10; depth += 1) {
      const nextCanonical = current.technicalSeo.canonical;
      if (typeof nextCanonical !== 'string' || isBlank(nextCanonical)) {
        break;
      }
      let nextUrl: string;
      try {
        nextUrl = new URL(nextCanonical, current.finalUrl).toString();
      } catch {
        break;
      }
      const nextKey = compareKey(nextUrl);
      // A canonical pointing at the current URL is a valid self-reference:
      // A -> A is not a cycle, and A -> B -> B terminates at B.
      if (nextKey === compareKey(current.finalUrl)) {
        break;
      }
      if (visited.has(nextKey)) {
        inCycle = true;
        chain.push(nextUrl);
        break;
      }
      visited.add(nextKey);
      chain.push(nextUrl);
      const nextPage = index.get(nextKey);
      if (nextPage === undefined) {
        break;
      }
      current = nextPage;
    }
    relations.push({
      url: page.url,
      canonical,
      resolvedCanonical: resolved,
      targetCrawled: target !== undefined,
      targetStatusCode: target?.technicalSeo.statusCode ?? null,
      targetNoindex: target?.technicalSeo.robots?.noindex ?? null,
      sitemapListed,
      sitemapListsDifferentUrl: pageListed && !sitemapListed,
      inCycle,
      chain,
    });
  }
  return relations;
}

function businessConsistency(pages: readonly HtmlPageEvidence[]): CrossPageAggregation['business'] {
  const fields: {
    field: 'name' | 'address' | 'phone';
    normalize: (value: string) => string;
    read: (page: HtmlPageEvidence) => string | null;
  }[] = [
    {
      field: 'name',
      normalize: (value) => stripLegalSuffix(value),
      read: (page) => page.localSeo.businessName ?? null,
    },
    {
      field: 'address',
      normalize: (value) => normalizeAddress(value),
      read: (page) => {
        const address = page.localSeo.address;
        const formatted = formatAddressValue(address);
        return formatted === '' ? null : formatted;
      },
    },
    {
      field: 'phone',
      normalize: (value) => value
        .split(',')
        .map((entry) => phoneKey(entry) ?? '')
        .filter((entry) => entry !== '')
        .sort()
        .join('|'),
      read: (page) => {
        const phones = page.localSeo.phones;
        return phones === undefined || phones === null || phones.length === 0 ? null : phones.join(', ');
      },
    },
  ];

  const observations: CrossPageAggregation['business']['observations'][number][] = [];
  const conflicts: CrossPageAggregation['business']['conflicts'][number][] = [];
  for (const { field, normalize, read } of fields) {
    const groups = new Map<string, { raw: string; pages: string[] }>();
    for (const page of pages) {
      const raw = read(page);
      if (raw === null || isBlank(raw)) {
        continue;
      }
      const key = normalize(raw);
      if (key === '') {
        continue;
      }
      const existing = groups.get(key);
      if (existing === undefined) {
        groups.set(key, { raw: normalizeWhitespace(raw), pages: [page.url] });
      } else {
        existing.pages.push(page.url);
      }
    }
    for (const group of groups.values()) {
      const observation = { field, value: group.raw, pages: group.pages };
      observations.push(observation);
      if (groups.size > 1) {
        conflicts.push(observation);
      }
    }
  }
  return { observations, conflicts };
}

export interface AggregationResult {
  aggregation: CrossPageAggregation;
  siteTechnical: SiteEvidence;
  coverage: CoverageAssessment;
  limitations: { code: 'incomplete-crawl' | 'sitemap-unavailable'; message: string }[];
}

/** Builds cross-page relationships from extracted pages; never fetches anything. */
export function aggregateEvidence(
  report: CrawlReport,
  pages: readonly HtmlPageEvidence[],
): AggregationResult {
  const coverage = assessCoverage(report);
  const index = buildPageIndex(pages);
  const graph = buildGraph(pages);
  const sitemap = sitemapAggregation(report, pages);
  const canonicals = canonicalRelations(pages, index, sitemap.listedKeys);
  const business = businessConsistency(pages);

  const orphanCandidates: string[] = [];
  for (const page of pages) {
    const key = compareKey(page.url);
    const inbound = graph.inbound.get(key);
    const hasInbound = inbound !== undefined && inbound.size > 0;
    const candidate = !hasInbound && page.provenance.discovery !== 'start' && page.provenance.crawlStatus !== 'skipped';
    if (candidate) {
      orphanCandidates.push(page.url);
    }
    // Orphan status is only asserted when the crawl covered the scope.
    page.technicalSeo.isOrphan = coverage.sufficient ? candidate : null;
  }

  const nodes = pages.map((page) => {
    const key = compareKey(page.url);
    const inbound = [...(graph.inbound.get(key) ?? [])];
    const outgoing = [...(graph.edges.get(key)?.keys() ?? [])];
    return {
      url: page.url,
      depth: page.provenance.depth,
      discovery: page.provenance.discovery,
      inbound,
      outboundInternal: outgoing,
      orphanCandidate: coverage.sufficient && orphanCandidates.includes(page.url),
    };
  });

  const edges: CrossPageAggregation['linkGraph']['edges'][number][] = [];
  for (const [from, targets] of graph.edges) {
    for (const [to, anchors] of targets) {
      edges.push({ from, to, anchors: [...anchors] });
    }
  }

  const orphans = {
    eligible: coverage.sufficient,
    reason: coverage.reason,
    candidates: coverage.sufficient ? orphanCandidates : [],
  };

  const limitations: AggregationResult['limitations'] = [];
  if (!coverage.sufficient) {
    limitations.push({
      code: 'incomplete-crawl',
      message: `Orphan detection is disabled because the crawl did not cover the full scope (${coverage.reason}).`,
    });
  }
  if (!sitemap.aggregation.reported) {
    limitations.push({
      code: 'sitemap-unavailable',
      message: 'No sitemap <loc> values were collected, so sitemap membership is unverified.',
    });
  }

  const siteTechnical: SiteEvidence = {
    robotsTxt: report.robots === null
      ? null
      : {
        exists: report.robots.fetched ? true : report.robots.statusCode === 404 ? false : null,
        statusCode: report.robots.statusCode,
        blocksSite: null,
      },
    sitemap: sitemap.evidence,
    crawlCoverage: {
      sufficient: coverage.sufficient,
      coverageRatio: coverage.coverageRatio,
      pagesDiscovered: coverage.pagesDiscovered,
      pagesAudited: coverage.pagesAudited,
    },
  };

  return {
    aggregation: {
      duplicateTitles: duplicateGroups(pages, (page) => page.technicalSeo.title ?? null),
      duplicateMetaDescriptions: duplicateGroups(pages, (page) => page.technicalSeo.metaDescription ?? null),
      duplicateMainContent: duplicateGroups(pages, (page) => page.technicalSeo.mainContentHash ?? null),
      linkGraph: { nodes, edges },
      canonicals,
      business,
      sitemap: sitemap.aggregation,
      orphans,
    },
    siteTechnical,
    coverage,
    limitations,
  };
}
