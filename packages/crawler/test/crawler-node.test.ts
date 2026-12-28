import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { Crawler } from '../src/index.js';
import type { CrawlReport } from '../src/index.js';

let server: Server;
let origin = '';
const methods: string[] = [];
const agents: string[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    methods.push(req.method ?? '');
    agents.push(String(req.headers['user-agent'] ?? ''));
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (path === '/robots.txt') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end(`User-agent: *\nDisallow: /admin\nSitemap: ${origin}/sitemap.xml`);
      return;
    }
    if (path === '/sitemap.xml') {
      res.writeHead(200, { 'content-type': 'application/xml' });
      res.end(`<urlset><url><loc>${origin}/</loc></url><url><loc>${origin}/about</loc></url></urlset>`);
      return;
    }
    if (path === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<html><body>
        <a href="/about">about</a>
        <a href="/missing">missing</a>
        <a href="/admin/secret">admin</a>
        <a href="https://other.example/x">external</a>
      </body></html>`);
      return;
    }
    if (path === '/about') {
      res.writeHead(200, { 'content-type': 'text/html; charset=iso-8859-1' });
      res.end(Buffer.from('<html><body><p>caf\xe9</p></body></html>', 'latin1'));
      return;
    }
    if (path === '/admin/secret') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html><body>secret</body></html>');
      return;
    }
    res.writeHead(404, { 'content-type': 'text/html' });
    res.end('<html><body>not found</body></html>');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('server did not start');
  }
  origin = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('crawler with a controlled local HTTP server', () => {
  let report: CrawlReport;

  beforeAll(async () => {
    report = await new Crawler().crawl(`${origin}/`, {
      allowPrivateAddresses: true,
      minHostDelayMs: 0,
      maxRetries: 0,
      timeoutMs: 3_000,
      maxPages: 10,
    });
  });

  it('only issues read-only GET requests with the configured user agent', () => {
    expect(methods.length).toBeGreaterThan(0);
    expect(methods.every((method) => method === 'GET')).toBe(true);
    expect(agents.every((agent) => agent.includes('YogiNetworkAuditor'))).toBe(true);
  });

  it('fetches robots.txt and the sitemap', () => {
    expect(report.robots?.fetched).toBe(true);
    expect(report.sitemaps[0]?.type).toBe('urlset');
  });

  it('records status, headers, TTFB and retained HTML', () => {
    const home = report.pages.find((page) => page.url === `${origin}/`)!;
    expect(home.status).toBe('ok');
    expect(home.statusCode).toBe(200);
    expect(typeof home.ttfbMs).toBe('number');
    expect(home.headers?.['content-type']).toContain('text/html');
    expect(home.html).toContain('/about');
    expect(home.links.internal.length).toBe(3);
    expect(home.links.external).toHaveLength(1);
    expect(home.discovery).toBe('start');
  });

  it('detects the declared character encoding', () => {
    const about = report.pages.find((page) => page.url === `${origin}/about`)!;
    expect(about.charset).toBe('iso-8859-1');
    expect(about.html).toContain('café');
  });

  it('respects robots.txt and reports 404 pages accurately', () => {
    const admin = report.pages.find((page) => page.url === `${origin}/admin/secret`)!;
    expect(admin.status).toBe('skipped');
    expect(admin.error).toBe('robots-disallowed');
    expect(report.coverage.robotsBlocked).toBe(1);

    const missing = report.pages.find((page) => page.url === `${origin}/missing`)!;
    expect(missing.status).toBe('error');
    expect(missing.statusCode).toBe(404);
    expect(report.coverage.failed).toBe(1);
    expect(report.status).toBe('completed');
  });
});
