import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CRAWL_CONFIG,
  hasDateSegments,
  normalizeUrl,
  resolveCrawlConfig,
  urlKey,
} from '../src/index.js';
import { checkDestination, isBlockedAddress, isBlockedIpv4 } from '../src/index.js';
import { crawlDelayFor, isPathAllowed, parseRobots } from '../src/index.js';
import { parseSitemap } from '../src/index.js';
import { gzipSync } from 'node:zlib';
import { lookupByHost } from './helpers.js';

describe('url normalization', () => {
  it('strips fragments and tracking parameters by default', () => {
    expect(normalizeUrl('https://Example.com/Path#frag', undefined, DEFAULT_CRAWL_CONFIG))
      .toBe('https://example.com/Path');
    expect(normalizeUrl('/about?utm_source=x&id=2', 'https://example.com/', DEFAULT_CRAWL_CONFIG))
      .toBe('https://example.com/about?id=2');
    expect(normalizeUrl('/x', 'https://example.com/', { ...DEFAULT_CRAWL_CONFIG, queryHandling: 'strip-all' }))
      .toBe('https://example.com/x');
    expect(normalizeUrl('/x?a=1', 'https://example.com/', { ...DEFAULT_CRAWL_CONFIG, queryHandling: 'keep' }))
      .toBe('https://example.com/x?a=1');
  });

  it('rejects non-http protocols and invalid URLs', () => {
    expect(normalizeUrl('mailto:a@b.example', 'https://example.com/', DEFAULT_CRAWL_CONFIG)).toBeUndefined();
    expect(normalizeUrl('javascript:void(0)', 'https://example.com/', DEFAULT_CRAWL_CONFIG)).toBeUndefined();
    expect(normalizeUrl('ht!tp://bad', undefined, DEFAULT_CRAWL_CONFIG)).toBeUndefined();
  });

  it('builds duplicate keys ignoring trailing slashes', () => {
    expect(urlKey('https://example.com/a/')).toBe(urlKey('https://example.com/a'));
    expect(urlKey('https://example.com/a#x')).toBe(urlKey('https://example.com/a'));
    expect(urlKey('https://example.com/a?x=1')).not.toBe(urlKey('https://example.com/a'));
  });

  it('detects calendar-like paths', () => {
    expect(hasDateSegments('https://example.com/2024/05/12/post')).toBe(true);
    expect(hasDateSegments('https://example.com/2024/05')).toBe(true);
    expect(hasDateSegments('https://example.com/2024-report')).toBe(false);
  });

  it('clamps configuration values', () => {
    const config = resolveCrawlConfig({ maxPages: 0, concurrency: 99, maxDepth: -1 });
    expect(config.maxPages).toBe(1);
    expect(config.concurrency).toBe(10);
    expect(config.maxDepth).toBe(0);
  });
});

describe('robots.txt parsing', () => {
  const robots = parseRobots([
    'User-agent: *',
    'Disallow: /private',
    'Allow: /private/public',
    'Crawl-delay: 1.5',
    '',
    'User-agent: YogiNetworkAuditor',
    'Disallow: /blocked-for-us',
    'Sitemap: https://example.com/sitemap.xml',
  ].join('\n'));

  it('applies longest-match rules for the wildcard group', () => {
    expect(isPathAllowed(robots, '/', '*')).toBe(true);
    expect(isPathAllowed(robots, '/private/secret', '*')).toBe(false);
    expect(isPathAllowed(robots, '/private/public/page', '*')).toBe(true);
    expect(isPathAllowed(robots, '/public', '*')).toBe(true);
  });

  it('prefers a specific user-agent group', () => {
    const ua = 'YogiNetworkAuditor/0.1';
    expect(isPathAllowed(robots, '/blocked-for-us', ua)).toBe(false);
    expect(isPathAllowed(robots, '/private/secret', ua)).toBe(true);
    expect(crawlDelayFor(robots, '*')).toBe(1500);
    expect(crawlDelayFor(robots, ua)).toBeNull();
  });

  it('exposes sitemaps and supports wildcard patterns', () => {
    expect(robots.sitemaps).toEqual(['https://example.com/sitemap.xml']);
    const wildcard = parseRobots('User-agent: *\nDisallow: /*.pdf$');
    expect(isPathAllowed(wildcard, '/doc.pdf', '*')).toBe(false);
    expect(isPathAllowed(wildcard, '/doc.pdf.html', '*')).toBe(true);
  });
});

describe('sitemap parsing', () => {
  it('parses urlset documents', () => {
    const parsed = parseSitemap(Buffer.from(
      '<?xml version="1.0"?><urlset><url><loc>https://example.com/a</loc></url><url><loc>https://example.com/b?x=1&amp;y=2</loc></url></urlset>',
    ));
    expect(parsed.type).toBe('urlset');
    expect(parsed.urls).toEqual(['https://example.com/a', 'https://example.com/b?x=1&y=2']);
  });

  it('parses sitemap indexes and gzip bodies', () => {
    const index = parseSitemap(Buffer.from(
      '<sitemapindex><sitemap><loc>https://example.com/sitemap-1.xml</loc></sitemap></sitemapindex>',
    ));
    expect(index.type).toBe('sitemapindex');
    expect(index.sitemaps).toEqual(['https://example.com/sitemap-1.xml']);

    const gz = gzipSync(Buffer.from('<urlset><url><loc>https://example.com/a</loc></url></urlset>'));
    expect(parseSitemap(new Uint8Array(gz)).urls).toEqual(['https://example.com/a']);
  });
});

describe('destination safety', () => {
  it('blocks private, loopback and link-local addresses', () => {
    for (const address of ['127.0.0.1', '10.0.0.1', '172.16.0.1', '192.168.1.1', '169.254.1.1', '0.0.0.0']) {
      expect(isBlockedIpv4(address)).toBe(true);
    }
    expect(isBlockedIpv4('93.184.216.34')).toBe(false);
    expect(isBlockedAddress('::1')).toBe(true);
    expect(isBlockedAddress('fe80::1')).toBe(true);
    expect(isBlockedAddress('fd00::1')).toBe(true);
    expect(isBlockedAddress('2001:4860:4860::8888')).toBe(false);
  });

  it('checks resolved destinations and DNS failures', async () => {
    expect((await checkDestination('https://example.com/', lookupByHost({ 'example.com': ['93.184.216.34'] }))).blocked).toBe(false);
    expect((await checkDestination('https://example.com/', lookupByHost({ 'example.com': ['10.1.2.3'] }))).blocked).toBe(true);
    expect((await checkDestination('https://missing.example/', lookupByHost({}))).reason).toBe('dns-error');
    expect((await checkDestination('http://127.0.0.1/', lookupByHost({}))).blocked).toBe(true);
  });
});
