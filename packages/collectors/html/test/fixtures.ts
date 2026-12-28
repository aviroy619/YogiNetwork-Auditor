import type { CrawlPage, CrawlReport, RobotsReport, SitemapReport } from '@yoginetwork/crawler';

export function crawlPage(overrides: Partial<CrawlPage> & { url: string }): CrawlPage {
  return {
    requestedUrl: overrides.url,
    finalUrl: overrides.url,
    status: 'ok',
    statusCode: 200,
    error: null,
    contentType: 'text/html; charset=utf-8',
    charset: 'utf-8',
    ttfbMs: 120,
    responseSizeBytes: 4096,
    truncated: false,
    redirectChain: [],
    headers: { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'gzip', 'cache-control': 'max-age=600' },
    depth: 0,
    referrer: null,
    discovery: 'start',
    links: { internal: [], external: [] },
    ...overrides,
  };
}

export function crawlReport(
  pages: readonly CrawlPage[],
  overrides: Partial<CrawlReport> = {},
): CrawlReport {
  const robots: RobotsReport = {
    url: 'https://acme.test/robots.txt',
    fetched: true,
    statusCode: 200,
    crawlDelayMs: null,
    sitemaps: ['https://acme.test/sitemap.xml'],
    groups: 1,
  };
  const sitemaps: SitemapReport[] = [{
    url: 'https://acme.test/sitemap.xml',
    type: 'urlset',
    urls: 8,
    sitemaps: 0,
    locations: [
      'https://acme.test/',
      'https://acme.test/about',
      'https://acme.test/contact',
      'https://acme.test/services',
      'https://acme.test/copy',
      'https://acme.test/truncated',
      'https://acme.test/api',
      'https://acme.test/removed',
    ],
  }];
  return {
    startUrl: 'https://acme.test/',
    startOrigin: 'https://acme.test',
    mode: 'site',
    status: 'completed',
    completionReasons: [],
    pages,
    robots,
    sitemaps,
    coverage: {
      discovered: pages.length,
      crawled: pages.length,
      failed: 0,
      blocked: 0,
      timedOut: 0,
      robotsBlocked: 0,
      skipped: 0,
      queryTrapSkipped: 0,
      calendarTrapSkipped: 0,
      outOfScopeSkipped: 0,
      maxPagesReached: false,
      maxDepthReached: false,
    },
    startedAt: '2026-01-01T00:00:00.000Z',
    finishedAt: '2026-01-01T00:00:05.000Z',
    durationMs: 5000,
    ...overrides,
  };
}
