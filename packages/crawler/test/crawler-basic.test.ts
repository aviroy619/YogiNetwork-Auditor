import { describe, expect, it } from 'vitest';
import type { CrawlProgressEvent } from '../src/index.js';
import { BASE_CONFIG, crawlerFor, createSiteTransport, pageByUrl } from './site.js';

describe('single-page mode', () => {
  it('fetches only the start URL and records links without following them', async () => {
    const mock = createSiteTransport();
    const report = await crawlerFor(mock).crawl('https://example.com/', {
      ...BASE_CONFIG,
      mode: 'single',
      respectRobotsTxt: false,
      useSitemaps: false,
    });

    expect(report.status).toBe('completed');
    expect(report.mode).toBe('single');
    expect(report.pages).toHaveLength(1);
    expect(report.robots).toBeNull();
    expect(report.sitemaps).toEqual([]);
    expect(mock.requests).toHaveLength(1);
    expect(mock.requests[0]?.url).toBe('https://example.com/');

    const page = report.pages[0]!;
    expect(page.status).toBe('ok');
    expect(page.statusCode).toBe(200);
    expect(page.html).toContain('/about');
    expect(page.links.internal.map((link) => link.url)).toEqual([
      'https://example.com/about',
      'https://example.com/contact',
      'https://example.com/private/secret',
    ]);
    expect(page.links.external.map((link) => link.url)).toEqual(['https://other.example/out']);
    expect(page.depth).toBe(0);
    expect(page.discovery).toBe('start');
    expect(page.referrer).toBeNull();
    expect(typeof page.ttfbMs).toBe('number');
    expect(page.charset).toBe('utf-8');
  });
});

describe('site mode discovery', () => {
  it('crawls robot-respecting links and sitemap entries once', async () => {
    const mock = createSiteTransport();
    const report = await crawlerFor(mock).crawl('https://example.com/', BASE_CONFIG);

    expect(report.status).toBe('completed');
    expect(report.robots?.fetched).toBe(true);
    expect(report.robots?.sitemaps).toEqual(['https://example.com/sitemap.xml']);
    expect(report.sitemaps).toHaveLength(1);
    expect(report.sitemaps[0]?.type).toBe('urlset');

    const urls = report.pages.map((page) => page.url).sort();
    expect(urls).toEqual([
      'https://example.com/',
      'https://example.com/about',
      'https://example.com/contact',
      'https://example.com/private/secret',
    ]);
    expect(pageByUrl(report.pages, 'https://example.com/private/secret')?.status).toBe('skipped');
    expect(pageByUrl(report.pages, 'https://example.com/private/secret')?.error).toBe('robots-disallowed');
    expect(report.coverage.robotsBlocked).toBe(1);
    expect(report.coverage.crawled).toBe(3);
    expect(report.coverage.discovered).toBe(4);
    expect(report.completionReasons).toContain('queue-exhausted');

    const contact = pageByUrl(report.pages, 'https://example.com/contact')!;
    expect(contact.discovery).toBe('link');
    expect(contact.depth).toBe(1);
    expect(contact.referrer).toBe('https://example.com/');

    const about = pageByUrl(report.pages, 'https://example.com/about')!;
    expect(about.discovery).toBe('sitemap');
    expect(about.depth).toBe(1);
  });

  it('stops at maxPages with partial completion and coverage', async () => {
    const mock = createSiteTransport();
    const report = await crawlerFor(mock).crawl('https://example.com/', {
      ...BASE_CONFIG,
      maxPages: 2,
    });

    expect(report.status).toBe('partial');
    expect(report.pages).toHaveLength(2);
    expect(report.coverage.maxPagesReached).toBe(true);
    expect(report.completionReasons).toContain('max-pages');
  });

  it('does not follow links beyond maxDepth', async () => {
    const mock = createSiteTransport({
      'https://example.com/': {
        statusCode: 200,
        headers: { 'content-type': 'text/html' },
        body: '<html><body><a href="/child">child</a></body></html>',
      },
    });
    const report = await crawlerFor(mock).crawl('https://example.com/', {
      ...BASE_CONFIG,
      maxDepth: 0,
      useSitemaps: false,
    });

    expect(report.pages).toHaveLength(1);
    expect(report.pages[0]?.links.internal).toHaveLength(1);
    expect(report.coverage.maxDepthReached).toBe(true);
  });

  it('reports progress events and supports cancellation', async () => {
    const events: CrawlProgressEvent[] = [];
    const mock = createSiteTransport();
    const report = await crawlerFor(mock).crawl('https://example.com/', {
      ...BASE_CONFIG,
      onProgress: (event) => events.push(event),
    });
    expect(report.status).toBe('completed');
    expect(events[0]?.type).toBe('start');
    expect(events.some((event) => event.type === 'robots')).toBe(true);
    expect(events.some((event) => event.type === 'sitemap')).toBe(true);
    expect(events.some((event) => event.type === 'page')).toBe(true);
    expect(events[events.length - 1]?.type).toBe('complete');

    const controller = new AbortController();
    controller.abort();
    const abortedMock = createSiteTransport();
    const cancelled = await crawlerFor(abortedMock).crawl('https://example.com/', {
      ...BASE_CONFIG,
      signal: controller.signal,
    });
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.completionReasons).toContain('cancelled');
  });
});
