import { describe, expect, it } from 'vitest';
import { createTechnicalSeoEngine, technicalSeoRules } from '../src/index.js';
import { makeData, makePage } from './fixtures.js';

describe('technical SEO rules integration', () => {
  it('registers the 45 technical SEO rules with unique ids', () => {
    expect(technicalSeoRules).toHaveLength(45);
    const ids = technicalSeoRules.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith('technical-seo.'))).toBe(true);
    expect(technicalSeoRules.every((rule) => rule.category === 'technical-seo')).toBe(true);
  });

  it('passes a healthy page and site without findings', async () => {
    const report = await createTechnicalSeoEngine().run({
      target: { url: 'https://acme.example/' },
      data: { technicalSeo: makeData() },
    });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesExecuted).toBe(45);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('returns no findings when no technical SEO data was collected', async () => {
    const report = await createTechnicalSeoEngine().run({ target: { url: 'https://acme.example/' } });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('reports a mix of confirmed issues and heuristic warnings on a broken page', async () => {
    const badPage = makePage({
      title: null,
      metaDescription: null,
      headings: [{ level: 2, text: 'Only a subheading' }],
      wordCount: 12,
      robots: { index: false, noindex: true, directives: ['noindex'] },
      canonical: null,
      canonicalCount: undefined,
      canonicalTarget: undefined,
      links: [{ href: '/gone', text: '', internal: true, check: { status: 'broken', statusCode: 404 } }],
      resources: [{ url: 'http://cdn.example/app.js', type: 'script' }],
      images: [
        { src: '/missing.jpg', alt: null },
        { src: '/broken.jpg', alt: 'x', check: { status: 'broken', statusCode: 404 } },
      ],
      redirect: { hops: 3 },
      soft404: { isSoft404: true },
      isOrphan: true,
      crawlDepth: 9,
    });

    const report = await createTechnicalSeoEngine().run({
      target: { url: 'https://acme.example/' },
      data: { technicalSeo: makeData({ pages: [badPage] }) },
    });

    const ruleIds = report.findings.map((finding) => finding.ruleId);
    expect(ruleIds).toEqual(expect.arrayContaining([
      'technical-seo.missing-title',
      'technical-seo.missing-meta-description',
      'technical-seo.missing-h1',
      'technical-seo.thin-content',
      'technical-seo.unexpected-noindex',
      'technical-seo.broken-internal-links',
      'technical-seo.empty-anchor-text',
      'technical-seo.redirect-chain',
      'technical-seo.orphan-pages',
      'technical-seo.excessive-crawl-depth',
      'technical-seo.soft-404',
      'technical-seo.mixed-content',
      'technical-seo.missing-image-alt',
      'technical-seo.broken-images',
    ]));
    expect(report.findings.some((finding) => finding.classification === 'confirmed')).toBe(true);
    expect(report.findings.some((finding) => finding.classification === 'heuristic')).toBe(true);
    expect(report.summary.rulesErrored).toBe(0);
    expect(report.findings.every((finding) => finding.evidence.length > 0)).toBe(true);
    expect(report.findings.every((finding) => finding.recommendation !== undefined)).toBe(true);
  });
});
