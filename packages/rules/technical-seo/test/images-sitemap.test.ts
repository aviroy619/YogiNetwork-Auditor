import { describe, expect, it } from 'vitest';
import {
  brokenImagesRule,
  missingImageAltRule,
  sitemapFailedUrlsRule,
  sitemapMissingPagesRule,
  sitemapNoindexUrlsRule,
  sitemapNonCanonicalUrlsRule,
} from '../src/index.js';
import { SITEMAP_URL, findingsFor, makeData, makePage, pageOnly } from './fixtures.js';

describe('technical-seo.missing-image-alt', () => {
  it('reports images without alt text', async () => {
    const missing = await findingsFor(missingImageAltRule, pageOnly({
      images: [{ src: '/a.jpg', alt: null }],
    }));
    expect(missing).toHaveLength(1);
    expect(missing[0]?.classification).toBe('confirmed');

    const empty = await findingsFor(missingImageAltRule, pageOnly({ images: [{ src: '/a.jpg', alt: '' }] }));
    expect(empty).toHaveLength(1);
    expect(empty[0]).toMatchObject({ severity: 'low', classification: 'heuristic', confidence: 'low', title: 'Image has an empty alt attribute' });
    expect(empty[0]?.description).toContain('marks the image as decorative');
    expect(empty[0]?.recommendation).toContain('If the image carries information');
    expect(empty[0]?.recommendation).not.toContain('role="presentation"');
  });

  it('keeps a missing alt attribute as a medium confirmed finding', async () => {
    const findings = await findingsFor(missingImageAltRule, pageOnly({ images: [{ src: '/a.jpg', alt: null }] }));
    expect(findings[0]).toMatchObject({ severity: 'medium', classification: 'confirmed', confidence: 'high', title: 'Image has no alt attribute' });
  });

  it('respects decorative images and uncollected alt state', async () => {
    expect(await findingsFor(missingImageAltRule, pageOnly({
      images: [{ src: '/bg.jpg', alt: '', decorative: true }],
    }))).toEqual([]);
    expect(await findingsFor(missingImageAltRule, pageOnly({
      images: [{ src: '/bg.jpg', alt: null, role: 'presentation' }],
    }))).toEqual([]);
    expect(await findingsFor(missingImageAltRule, pageOnly({ images: [{ src: '/a.jpg' }] }))).toEqual([]);
    expect(await findingsFor(missingImageAltRule, pageOnly({ images: undefined }))).toEqual([]);
  });
});

describe('technical-seo.broken-images', () => {
  it('reports images that failed to load', async () => {
    const findings = await findingsFor(brokenImagesRule, pageOnly({
      images: [{ src: '/missing.jpg', alt: 'x', check: { status: 'broken', statusCode: 404 } }],
    }));
    expect(findings).toHaveLength(1);
  });

  it('passes working images and uncollected checks', async () => {
    expect(await findingsFor(brokenImagesRule, pageOnly())).toEqual([]);
    expect(await findingsFor(brokenImagesRule, pageOnly({
      images: [{ src: '/a.jpg', alt: 'x' }],
    }))).toEqual([]);
  });
});

const withSitemap = (
  urls: readonly { url: string; statusCode?: number | null; noindex?: boolean | null; canonicalUrl?: string | null }[] | null,
  pageOverrides = {},
  sitemapOverrides = {},
) => makeData({
  pages: [makePage(pageOverrides)],
  site: {
    sitemap: { url: SITEMAP_URL, fetched: true, statusCode: 200, urls, ...sitemapOverrides },
  },
});

describe('technical-seo.sitemap-failed-urls', () => {
  it('reports sitemap entries that return errors', async () => {
    const findings = await findingsFor(sitemapFailedUrlsRule, withSitemap([
      { url: 'https://acme.example/missing', statusCode: 404 },
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('passes healthy entries and uncollected sitemaps', async () => {
    expect(await findingsFor(sitemapFailedUrlsRule, withSitemap([
      { url: 'https://acme.example/', statusCode: 200 },
    ]))).toEqual([]);
    expect(await findingsFor(sitemapFailedUrlsRule, makeData({ site: undefined }))).toEqual([]);
  });
});

describe('technical-seo.sitemap-noindex-urls', () => {
  it('reports noindex entries from the sitemap or the matched page', async () => {
    const explicit = await findingsFor(sitemapNoindexUrlsRule, withSitemap([
      { url: 'https://acme.example/', noindex: true },
    ]));
    expect(explicit).toHaveLength(1);

    const matched = await findingsFor(sitemapNoindexUrlsRule, withSitemap(
      [{ url: 'https://acme.example/' }],
      { robots: { index: false, noindex: true } },
    ));
    expect(matched).toHaveLength(1);
  });

  it('passes indexable entries and uncollected sitemaps', async () => {
    expect(await findingsFor(sitemapNoindexUrlsRule, withSitemap([
      { url: 'https://acme.example/', noindex: false },
    ]))).toEqual([]);
    expect(await findingsFor(sitemapNoindexUrlsRule, makeData({ site: undefined }))).toEqual([]);
  });
});

describe('technical-seo.sitemap-non-canonical-urls', () => {
  it('reports entries canonicalising elsewhere', async () => {
    const findings = await findingsFor(sitemapNonCanonicalUrlsRule, withSitemap([
      { url: 'https://acme.example/old', canonicalUrl: 'https://acme.example/new' },
    ]));
    expect(findings).toHaveLength(1);
  });

  it('passes canonical entries and entries without canonical evidence', async () => {
    expect(await findingsFor(sitemapNonCanonicalUrlsRule, withSitemap([
      { url: 'https://acme.example/', canonicalUrl: 'https://acme.example/' },
      { url: 'https://acme.example/about' },
    ]))).toEqual([]);
  });
});

describe('technical-seo.sitemap-missing-pages', () => {
  it('reports indexable pages absent from the sitemap', async () => {
    const findings = await findingsFor(sitemapMissingPagesRule, withSitemap([
      { url: 'https://acme.example/about', statusCode: 200 },
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('passes listed pages and skips non-indexable pages', async () => {
    expect(await findingsFor(sitemapMissingPagesRule, withSitemap([
      { url: 'https://acme.example/', statusCode: 200 },
    ]))).toEqual([]);
    expect(await findingsFor(sitemapMissingPagesRule, withSitemap(
      [{ url: 'https://acme.example/about' }],
      { robots: { index: false, noindex: true } },
    ))).toEqual([]);
  });

  it('does not report without a collected sitemap or when the sitemap failed', async () => {
    expect(await findingsFor(sitemapMissingPagesRule, makeData({ site: undefined }))).toEqual([]);
    expect(await findingsFor(sitemapMissingPagesRule, withSitemap(
      [{ url: 'https://acme.example/about' }],
      {},
      { statusCode: 500 },
    ))).toEqual([]);
  });
});
