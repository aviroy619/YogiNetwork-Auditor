import { describe, expect, it } from 'vitest';
import { BASE_CONFIG, crawlerFor, createSiteTransport, pageByUrl } from './site.js';
import { htmlPage, lookupByHost } from './helpers.js';

const singleConfig = {
  ...BASE_CONFIG,
  mode: 'single' as const,
  respectRobotsTxt: false,
  useSitemaps: false,
};

describe('errors, rate limits and timeouts', () => {
  it('records HTTP errors without failing the crawl', async () => {
    const mock = createSiteTransport({
      'https://example.com/missing': {
        statusCode: 404,
        headers: { 'content-type': 'text/html' },
        body: '<html>missing</html>',
      },
    });
    const report = await crawlerFor(mock).crawl('https://example.com/missing', singleConfig);
    expect(report.pages[0]?.status).toBe('error');
    expect(report.pages[0]?.statusCode).toBe(404);
    expect(report.pages[0]?.error).toBe('http-404');
    expect(report.coverage.failed).toBe(1);
  });

  it('reports timed out requests', async () => {
    const mock = createSiteTransport({
      'https://example.com/slow': { statusCode: 200, error: { code: 'ETIMEDOUT', message: 'timeout' } },
    });
    const report = await crawlerFor(mock).crawl('https://example.com/slow', singleConfig);
    expect(report.pages[0]?.status).toBe('timeout');
    expect(report.coverage.timedOut).toBe(1);
  });

  it('retries 429 responses and honours Retry-After', async () => {
    let calls = 0;
    const mock = createSiteTransport({
      'https://example.com/limited': () => {
        calls += 1;
        return calls < 3
          ? { statusCode: 429, headers: { 'retry-after': '0' } }
          : htmlPage([], 'ok');
      },
    });
    const report = await crawlerFor(mock).crawl('https://example.com/limited', {
      ...singleConfig,
      maxRetries: 2,
    });

    expect(report.pages[0]?.status).toBe('ok');
    expect(calls).toBe(3);
  });

  it('reports rate limiting that persists after retries', async () => {
    const mock = createSiteTransport({
      'https://example.com/limited': {
        statusCode: 429,
        headers: { 'retry-after': '0' },
      },
    });
    const report = await crawlerFor(mock).crawl('https://example.com/limited', {
      ...singleConfig,
      maxRetries: 1,
    });
    expect(report.pages[0]?.status).toBe('error');
    expect(report.pages[0]?.error).toBe('rate-limited');
  });

  it('reports network errors as failed pages', async () => {
    const mock = createSiteTransport({
      'https://example.com/boom': { statusCode: 200, error: { message: 'ECONNRESET' } },
    });
    const report = await crawlerFor(mock).crawl('https://example.com/boom', singleConfig);
    expect(report.pages[0]?.status).toBe('error');
    expect(report.pages[0]?.error).toContain('request-failed');
  });
});

describe('truncation and status reporting', () => {
  it('exposes truncated responses', async () => {
    const mock = createSiteTransport({
      'https://example.com/big': {
        statusCode: 200,
        headers: { 'content-type': 'text/html' },
        body: '<html><body><a href="/a">a</a></body></html>',
        truncated: true,
      },
    });
    const report = await crawlerFor(mock).crawl('https://example.com/big', singleConfig);
    expect(report.pages[0]?.truncated).toBe(true);
  });

  it('keeps robots-blocked pages distinct from failed pages', async () => {
    const mock = createSiteTransport();
    const report = await crawlerFor(mock, lookupByHost({ 'example.com': ['93.184.216.34'] }))
      .crawl('https://example.com/', BASE_CONFIG);
    const blocked = pageByUrl(report.pages, 'https://example.com/private/secret');
    expect(blocked?.status).toBe('skipped');
    expect(blocked?.error).toBe('robots-disallowed');
    expect(report.coverage.robotsBlocked).toBe(1);
    expect(report.coverage.blocked).toBe(0);
    expect(report.coverage.failed).toBe(0);
  });
});
