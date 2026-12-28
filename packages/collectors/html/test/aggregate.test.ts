import { describe, expect, it } from 'vitest';
import { collectHtmlEvidence } from '../src/index.js';
import { crawlPage, crawlReport } from './fixtures.js';
import { acmeReport } from './site.js';

const dataset = collectHtmlEvidence(acmeReport());

describe('cross-page duplicates', () => {
  it('groups duplicate titles and meta descriptions', () => {
    const titles = dataset.aggregation.duplicateTitles;
    expect(titles).toHaveLength(1);
    expect([...(titles[0]?.pages ?? [])].sort()).toEqual(['https://acme.test/', 'https://acme.test/services']);

    const descriptions = dataset.aggregation.duplicateMetaDescriptions;
    expect([...(descriptions[0]?.pages ?? [])].sort()).toEqual(['https://acme.test/', 'https://acme.test/services']);
  });

  it('groups pages with an identical main-content signature', () => {
    const content = dataset.aggregation.duplicateMainContent;
    expect(content).toHaveLength(1);
    expect([...(content[0]?.pages ?? [])].sort()).toEqual(['https://acme.test/copy', 'https://acme.test/services']);
    expect(content[0]?.confidence).toBe('high');
  });
});

describe('link graph and crawl depth', () => {
  it('records internal edges with anchor text and crawl depth', () => {
    const homeNode = dataset.aggregation.linkGraph.nodes.find((node) => node.url === 'https://acme.test/');
    expect(homeNode?.depth).toBe(0);
    expect(homeNode?.outboundInternal).toEqual(
      expect.arrayContaining(['https://acme.test/about', 'https://acme.test/services']),
    );
    const aboutNode = dataset.aggregation.linkGraph.nodes.find((node) => node.url === 'https://acme.test/about');
    expect(aboutNode?.depth).toBe(1);
    expect(aboutNode?.inbound).toContain('https://acme.test');
    const edge = dataset.aggregation.linkGraph.edges.find(
      (candidate) => candidate.from === 'https://acme.test' && candidate.to === 'https://acme.test/services',
    );
    expect(edge?.anchors.length).toBeGreaterThan(0);
  });

  it('asserts orphan status only when crawl coverage is sufficient', () => {
    expect(dataset.aggregation.orphans.eligible).toBe(true);
    expect(dataset.aggregation.orphans.candidates).toContain('https://acme.test/copy');
    const copy = dataset.pages.find((page) => page.url === 'https://acme.test/copy');
    expect(copy?.technicalSeo.isOrphan).toBe(true);
    expect(copy?.technicalSeo.crawlDepth).toBe(1);
    const services = dataset.pages.find((page) => page.url === 'https://acme.test/services');
    expect(services?.technicalSeo.isOrphan).toBe(false);
  });

  it('never marks pages orphaned when the crawl was incomplete', () => {
    const report = acmeReport();
    const partial = collectHtmlEvidence({
      ...report,
      status: 'partial',
      completionReasons: ['max-pages'],
      coverage: { ...report.coverage, maxPagesReached: true, discovered: 40, crawled: 8 },
    });
    expect(partial.aggregation.orphans.eligible).toBe(false);
    expect(partial.aggregation.orphans.candidates).toEqual([]);
    expect(partial.pages.every((page) => page.technicalSeo.isOrphan === null)).toBe(true);
    expect(partial.site.technicalSeo.crawlCoverage).toMatchObject({
      sufficient: false,
      pagesDiscovered: 40,
      pagesAudited: 8,
    });
    expect(partial.limitations.map((limitation) => limitation.code)).toContain('incomplete-crawl');
  });
});

describe('canonical relationships and sitemap evidence', () => {
  it('links canonicals to crawled targets and sitemap membership', () => {
    const homeRelation = dataset.aggregation.canonicals.find((relation) => relation.url === 'https://acme.test/');
    expect(homeRelation).toMatchObject({
      canonical: 'https://acme.test/',
      resolvedCanonical: 'https://acme.test/',
      targetCrawled: true,
      targetStatusCode: 200,
      sitemapListed: true,
      inCycle: false,
    });

    const servicesRelation = dataset.aggregation.canonicals.find(
      (relation) => relation.url === 'https://acme.test/services',
    );
    expect(servicesRelation).toMatchObject({
      canonical: 'https://acme.test/services-v2',
      targetCrawled: false,
      sitemapListed: false,
      sitemapListsDifferentUrl: true,
    });
    expect(servicesRelation?.chain).toContain('https://acme.test/services-v2');
  });

  it('reports urlset entries, missing pages and removed URLs', () => {
    expect(dataset.aggregation.sitemap).toMatchObject({
      reported: true,
      urlsetCount: 1,
    });
    expect(dataset.aggregation.sitemap.entries).toHaveLength(8);
    expect(dataset.aggregation.sitemap.listedNotCrawled).toEqual(['https://acme.test/removed']);
    expect(dataset.aggregation.sitemap.crawledNotListed).toContain('https://acme.test/conflict');
    const homeEntry = dataset.aggregation.sitemap.entries.find((entry) => entry.url === 'https://acme.test/');
    expect(homeEntry).toMatchObject({ statusCode: 200, noindex: false, canonicalUrl: 'https://acme.test/' });
    expect(dataset.auditData.technicalSeo.site?.sitemap?.urls).toHaveLength(8);
    expect(dataset.auditData.technicalSeo.site?.robotsTxt).toMatchObject({ exists: true, statusCode: 200 });
  });

  it('records sitemap evidence as unavailable instead of guessing', () => {
    const withoutSitemaps = collectHtmlEvidence({ ...acmeReport(), sitemaps: [] });
    expect(withoutSitemaps.aggregation.sitemap.reported).toBe(false);
    expect(withoutSitemaps.auditData.technicalSeo.site?.sitemap).toBeNull();
    expect(withoutSitemaps.limitations.map((limitation) => limitation.code)).toContain('sitemap-unavailable');
  });
});

describe('canonical chain classification', () => {
  const html = (canonical: string) => `<!doctype html><html><head><title>Canonical fixture</title><link rel="canonical" href="${canonical}"></head><body><main><p>Canonical fixture content.</p></main></body></html>`;
  const pages = [
    crawlPage({ url: 'https://acme.test/self', html: html('https://acme.test/self') }),
    crawlPage({ url: 'https://acme.test/cycle-a', html: html('https://acme.test/cycle-b') }),
    crawlPage({ url: 'https://acme.test/cycle-b', html: html('https://acme.test/cycle-a') }),
    crawlPage({ url: 'https://acme.test/chain-a', html: html('https://acme.test/chain-b') }),
    crawlPage({ url: 'https://acme.test/chain-b', html: html('https://acme.test/chain-b') }),
  ];
  const relations = collectHtmlEvidence(crawlReport(pages)).aggregation.canonicals;
  const relation = (url: string) => relations.find((entry) => entry.url === url);

  it('treats a self-referencing canonical as valid, not a cycle', () => {
    expect(relation('https://acme.test/self')).toMatchObject({
      inCycle: false,
      chain: ['https://acme.test/self'],
    });
  });

  it('detects a genuine two-page canonical cycle', () => {
    expect(relation('https://acme.test/cycle-a')).toMatchObject({
      inCycle: true,
      chain: ['https://acme.test/cycle-a', 'https://acme.test/cycle-b', 'https://acme.test/cycle-a'],
    });
    expect(relation('https://acme.test/cycle-b')?.inCycle).toBe(true);
  });

  it('terminates at a self-canonical target without reporting a cycle', () => {
    expect(relation('https://acme.test/chain-a')).toMatchObject({
      inCycle: false,
      chain: ['https://acme.test/chain-a', 'https://acme.test/chain-b'],
    });
    expect(relation('https://acme.test/chain-b')).toMatchObject({
      inCycle: false,
      chain: ['https://acme.test/chain-b'],
    });
  });
});

describe('business information consistency', () => {
  it('reports conflicting addresses and phones across pages', () => {
    const conflicts = dataset.aggregation.business.conflicts;
    const addressConflict = conflicts.filter((conflict) => conflict.field === 'address');
    expect(addressConflict.map((entry) => entry.value)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('12 Main Street'),
        expect.stringContaining('99 Other Road'),
      ]),
    );
    const phoneConflict = conflicts.filter((conflict) => conflict.field === 'phone');
    expect(phoneConflict.length).toBeGreaterThan(1);
    const observations = dataset.aggregation.business.observations;
    expect(observations.some((entry) => entry.field === 'name' && entry.value === 'Acme Plumbing')).toBe(true);
  });
});
