import { describe, expect, it } from 'vitest';
import {
  createExcessiveCrawlDepthRule,
  createOrphanPagesRule,
  resolveTechnicalSeoConfig,
} from '../src/index.js';
import { findingsFor, makeData, makePage, pageOnly } from './fixtures.js';

const config = resolveTechnicalSeoConfig();

const coverage = (overrides = {}) => makeData({
  site: { crawlCoverage: { sufficient: true, coverageRatio: 1, pagesDiscovered: 5, pagesAudited: 5, ...overrides } },
});

describe('technical-seo.orphan-pages', () => {
  it('reports orphan pages when coverage is sufficient', async () => {
    const data = makeData({
      pages: [makePage({ isOrphan: true })],
      site: { crawlCoverage: { sufficient: true, coverageRatio: 1, pagesDiscovered: 4, pagesAudited: 4 } },
    });
    const findings = await findingsFor(createOrphanPagesRule(config), data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('accepts sufficient coverage expressed only as a ratio', async () => {
    const data = makeData({
      pages: [makePage({ isOrphan: true })],
      site: { crawlCoverage: { coverageRatio: 0.95 } },
    });
    expect(await findingsFor(createOrphanPagesRule(config), data)).toHaveLength(1);
  });

  it('does not report without sufficient discovery coverage', async () => {
    const lowRatio = makeData({
      pages: [makePage({ isOrphan: true })],
      site: { crawlCoverage: { coverageRatio: 0.4 } },
    });
    expect(await findingsFor(createOrphanPagesRule(config), lowRatio)).toEqual([]);

    const insufficient = makeData({
      pages: [makePage({ isOrphan: true })],
      site: { crawlCoverage: { sufficient: false, coverageRatio: 1 } },
    });
    expect(await findingsFor(createOrphanPagesRule(config), insufficient)).toEqual([]);

    expect(await findingsFor(createOrphanPagesRule(config), makeData({ site: undefined }))).toEqual([]);
  });

  it('passes linked pages', async () => {
    expect(await findingsFor(createOrphanPagesRule(config), coverage())).toEqual([]);
  });
});

describe('technical-seo.excessive-crawl-depth', () => {
  it('warns for pages deeper than the configured maximum', async () => {
    const findings = await findingsFor(createExcessiveCrawlDepthRule(config), pageOnly({ crawlDepth: 7 }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('respects custom thresholds', async () => {
    expect(await findingsFor(
      createExcessiveCrawlDepthRule({ ...config, maxCrawlDepth: 10 }),
      pageOnly({ crawlDepth: 7 }),
    )).toEqual([]);
  });

  it('passes shallow pages and skips uncollected depth', async () => {
    expect(await findingsFor(createExcessiveCrawlDepthRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createExcessiveCrawlDepthRule(config), pageOnly({ crawlDepth: undefined }))).toEqual([]);
  });
});
