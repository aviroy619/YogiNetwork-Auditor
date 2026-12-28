import type { CrawlConfig, CrawlPage } from '../src/index.js';
import { Crawler } from '../src/index.js';
import type { DnsLookup } from '../src/index.js';
import type { MockRoute, MockTransport } from './helpers.js';
import {
  createMockTransport,
  htmlPage,
  publicLookup,
  sitemapXml,
} from './helpers.js';

export function createSiteTransport(overrides: Record<string, MockRoute> = {}): MockTransport {
  return createMockTransport({
    'https://example.com/robots.txt': {
      statusCode: 200,
      headers: { 'content-type': 'text/plain' },
      body: 'User-agent: *\nDisallow: /private\nSitemap: https://example.com/sitemap.xml',
    },
    'https://example.com/sitemap.xml': {
      statusCode: 200,
      headers: { 'content-type': 'application/xml' },
      body: sitemapXml(['https://example.com/about']),
    },
    'https://example.com/': htmlPage([
      '/about',
      '/contact?utm_source=x',
      '/private/secret',
      'https://other.example/out',
      'mailto:a@b.example',
      '#top',
    ]),
    'https://example.com/about': htmlPage(['/contact'], 'About Acme'),
    'https://example.com/contact': htmlPage([], 'Contact Acme'),
    'https://example.com/private/secret': htmlPage([], 'secret'),
    'https://other.example/out': htmlPage([], 'external'),
    ...overrides,
  });
}

export function crawlerFor(
  mock: MockTransport,
  lookup: DnsLookup = publicLookup,
): Crawler {
  return new Crawler({ transport: mock.transport, dnsLookup: lookup });
}

export const BASE_CONFIG: Partial<CrawlConfig> = {
  minHostDelayMs: 0,
  maxRetries: 0,
  timeoutMs: 1_000,
};

export function pageByUrl(pages: readonly CrawlPage[], url: string): CrawlPage | undefined {
  return pages.find((page) => page.url === url);
}
