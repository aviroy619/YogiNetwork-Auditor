import { describe, expect, it } from 'vitest';
import { Crawler } from '../src/index.js';
import { createMockTransport, htmlPage, publicLookup } from './helpers.js';

describe('crawl config hooks', () => {
  it('prioritizes queued URLs and keeps the default order without a hook', async () => {
    const mock = createMockTransport({
      'https://example.com/': htmlPage(['/z', '/a']),
      'https://example.com/z': htmlPage([]),
      'https://example.com/a': htmlPage([]),
    });
    const crawler = new Crawler({ transport: mock.transport, dnsLookup: publicLookup });
    const prioritized = await crawler.crawl('https://example.com/', { mode: 'site', maxPages: 3, prioritize: (url) => url.endsWith('/a') ? 0 : 1 });
    expect(prioritized.pages.map((page) => page.url)).toEqual(['https://example.com/', 'https://example.com/a', 'https://example.com/z']);
    const unchangedMock = createMockTransport({
      'https://example.com/': htmlPage(['/z', '/a']),
      'https://example.com/z': htmlPage([]),
      'https://example.com/a': htmlPage([]),
    });
    const unchanged = await new Crawler({ transport: unchangedMock.transport, dnsLookup: publicLookup }).crawl('https://example.com/', { mode: 'site', maxPages: 3 });
    expect(unchanged.pages.map((page) => page.url)).toEqual(['https://example.com/', 'https://example.com/z', 'https://example.com/a']);
  });

  it('skips matching URLs but never skips the start URL', async () => {
    const mock = createMockTransport({
      'https://example.com/': htmlPage(['/skip', '/keep']),
      'https://example.com/skip': htmlPage([]),
      'https://example.com/keep': htmlPage([]),
    });
    const result = await new Crawler({ transport: mock.transport, dnsLookup: publicLookup }).crawl('https://example.com/', { mode: 'site', maxPages: 3, shouldEnqueue: (url) => !url.endsWith('/skip') });
    expect(result.pages.map((page) => page.url)).toEqual(['https://example.com/', 'https://example.com/keep']);
    expect(result.coverage.skipped).toBeGreaterThan(0);
  });
});
