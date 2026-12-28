import { describe, expect, it } from 'vitest';
import { BASE_CONFIG, crawlerFor, createSiteTransport } from './site.js';
import { htmlPage, sitemapIndexXml, sitemapXml } from './helpers.js';

describe('trap prevention', () => {
  it('caps distinct query variants per path', async () => {
    const links = Array.from({ length: 8 }, (_, index) => `/p?id=${index + 1}`);
    const overrides: Record<string, unknown> = {
      'https://example.com/': htmlPage(links),
    };
    for (let index = 1; index <= 8; index += 1) {
      overrides[`https://example.com/p?id=${index}`] = htmlPage([]);
    }
    const mock = createSiteTransport(overrides as never);
    const report = await crawlerFor(mock).crawl('https://example.com/', {
      ...BASE_CONFIG,
      respectRobotsTxt: false,
      useSitemaps: false,
      maxQueryVariantsPerPath: 3,
    });

    expect(report.pages).toHaveLength(4);
    expect(report.coverage.queryTrapSkipped).toBe(5);
  });

  it('caps calendar-like URLs', async () => {
    const links = ['/2024/01/01', '/2024/01/02', '/2024/01/03', '/2024/01/04', '/2024/01/05'];
    const overrides: Record<string, unknown> = {
      'https://example.com/': htmlPage(links),
    };
    for (const link of links) {
      overrides[`https://example.com${link}`] = htmlPage([]);
    }
    const mock = createSiteTransport(overrides as never);
    const report = await crawlerFor(mock).crawl('https://example.com/', {
      ...BASE_CONFIG,
      respectRobotsTxt: false,
      useSitemaps: false,
      maxDateSegmentsUrls: 2,
    });

    expect(report.pages).toHaveLength(3);
    expect(report.coverage.calendarTrapSkipped).toBe(3);
  });
});

describe('sitemap indexes', () => {
  it('follows sitemap indexes and crawls all child url sets', async () => {
    const mock = createSiteTransport({
      'https://example.com/': htmlPage([]),
      'https://example.com/robots.txt': {
        statusCode: 200,
        headers: { 'content-type': 'text/plain' },
        body: 'User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap-index.xml',
      },
      'https://example.com/sitemap-index.xml': {
        statusCode: 200,
        headers: { 'content-type': 'application/xml' },
        body: sitemapIndexXml([
          'https://example.com/sitemap-a.xml',
          'https://example.com/sitemap-b.xml',
        ]),
      },
      'https://example.com/sitemap-a.xml': {
        statusCode: 200,
        headers: { 'content-type': 'application/xml' },
        body: sitemapXml(['https://example.com/a']),
      },
      'https://example.com/sitemap-b.xml': {
        statusCode: 200,
        headers: { 'content-type': 'application/xml' },
        body: sitemapXml(['https://example.com/b']),
      },
      'https://example.com/a': htmlPage([]),
      'https://example.com/b': htmlPage([]),
    });

    const report = await crawlerFor(mock).crawl('https://example.com/', BASE_CONFIG);

    expect(report.sitemaps.map((sitemap) => sitemap.type)).toEqual(['sitemapindex', 'urlset', 'urlset']);
    expect(report.sitemaps[1]?.locations).toEqual(['https://example.com/a']);
    expect(report.pages.map((page) => page.url).sort()).toEqual([
      'https://example.com/',
      'https://example.com/a',
      'https://example.com/b',
    ]);
    expect(report.coverage.crawled).toBe(3);
  });

  it('reports out-of-scope sitemap submissions without fetching them', async () => {
    const mock = createSiteTransport({
      'https://example.com/robots.txt': {
        statusCode: 200,
        headers: { 'content-type': 'text/plain' },
        body: 'User-agent: *\nSitemap: https://other.example/sitemap.xml',
      },
    });
    const report = await crawlerFor(mock).crawl('https://example.com/', BASE_CONFIG);

    expect(report.sitemaps).toHaveLength(1);
    expect(report.sitemaps[0]?.error).toBe('out-of-scope');
    expect(mock.requests.some((request) => request.url.startsWith('https://other.example/'))).toBe(false);
  });

  it('tries the default sitemap path when robots.txt lists none', async () => {
    const mock = createSiteTransport({
      'https://example.com/robots.txt': {
        statusCode: 200,
        headers: { 'content-type': 'text/plain' },
        body: 'User-agent: *\nAllow: /',
      },
    });
    const report = await crawlerFor(mock).crawl('https://example.com/', BASE_CONFIG);
    expect(report.sitemaps[0]?.url).toBe('https://example.com/sitemap.xml');
  });
});
