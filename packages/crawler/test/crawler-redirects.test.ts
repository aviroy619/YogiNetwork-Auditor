import { describe, expect, it } from 'vitest';
import { BASE_CONFIG, crawlerFor, createSiteTransport } from './site.js';
import { htmlPage, lookupByHost } from './helpers.js';

const singleConfig = {
  ...BASE_CONFIG,
  mode: 'single' as const,
  respectRobotsTxt: false,
  useSitemaps: false,
};

describe('redirect handling', () => {
  it('records redirect chains and follows them to the final URL', async () => {
    const mock = createSiteTransport({
      'https://example.com/redirect': { statusCode: 301, headers: { location: '/final' } },
      'https://example.com/final': htmlPage([], 'final'),
    });
    const report = await crawlerFor(mock).crawl('https://example.com/redirect', singleConfig);

    const page = report.pages[0]!;
    expect(page.status).toBe('redirected');
    expect(page.finalUrl).toBe('https://example.com/final');
    expect(page.redirectChain).toEqual([
      { url: 'https://example.com/redirect', statusCode: 301, location: 'https://example.com/final' },
    ]);
    expect(page.html).toContain('final');
  });

  it('detects redirect loops', async () => {
    const mock = createSiteTransport({
      'https://example.com/a': { statusCode: 302, headers: { location: '/b' } },
      'https://example.com/b': { statusCode: 302, headers: { location: '/a' } },
    });
    const report = await crawlerFor(mock).crawl('https://example.com/a', singleConfig);
    expect(report.pages[0]?.status).toBe('error');
    expect(report.pages[0]?.error).toBe('redirect-loop');
  });

  it('limits redirect hops', async () => {
    const mock = createSiteTransport({
      'https://example.com/r1': { statusCode: 301, headers: { location: '/r2' } },
      'https://example.com/r2': { statusCode: 301, headers: { location: '/r3' } },
      'https://example.com/r3': htmlPage([]),
    });
    const report = await crawlerFor(mock).crawl('https://example.com/r1', {
      ...singleConfig,
      maxRedirects: 1,
    });
    expect(report.pages[0]?.error).toBe('too-many-redirects');
  });

  it('refuses redirects outside the configured scope', async () => {
    const mock = createSiteTransport({
      'https://example.com/out': { statusCode: 301, headers: { location: 'https://other.example/out' } },
    });
    const report = await crawlerFor(mock).crawl('https://example.com/out', singleConfig);
    expect(report.pages[0]?.status).toBe('error');
    expect(report.pages[0]?.error).toBe('redirect-out-of-scope');
  });

  it('revalidates redirect destinations against private addresses', async () => {
    const lookup = lookupByHost({
      'example.com': ['93.184.216.34'],
      'private.example': ['10.0.0.5'],
    });
    const mock = createSiteTransport({
      'https://example.com/r': { statusCode: 301, headers: { location: 'https://private.example/' } },
    });
    const report = await crawlerFor(mock, lookup).crawl('https://example.com/r', {
      ...singleConfig,
      respectRobotsTxt: true,
      allowedHosts: ['private.example'],
    });

    expect(report.pages[0]?.status).toBe('blocked');
    expect(report.pages[0]?.error).toContain('destination-blocked');
    expect(mock.requests.some((request) => request.url.startsWith('https://private.example/'))).toBe(false);
  });

  it('blocks private start URLs by default', async () => {
    const mock = createSiteTransport();
    const report = await crawlerFor(mock, lookupByHost({ 'private.example': ['10.0.0.5'] }))
      .crawl('https://private.example/', BASE_CONFIG);

    expect(report.status).toBe('failed');
    expect(report.pages[0]?.status).toBe('blocked');
    expect(report.completionReasons).toContain('start-url-blocked');
    expect(mock.requests).toHaveLength(0);
  });
});
