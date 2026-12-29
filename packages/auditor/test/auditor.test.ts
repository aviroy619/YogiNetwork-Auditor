import { describe, expect, it } from 'vitest';
import { parseArguments, runCli } from '../src/cli.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { auditSite } from '../src/index.js';

describe('auditor CLI contract', () => {
  it('parses site, browser, format and failure options', () => {
    const parsed = parseArguments(['https://example.test', '--site', '--max-pages', '3', '--browser', '--format', 'json', '--fail-on', 'high']);
    expect(parsed.positionals).toEqual(['https://example.test']);
    expect(parsed.values).toMatchObject({ site: true, browser: true, 'max-pages': '3', format: 'json', 'fail-on': 'high' });
  });
  it('keeps private packages in devDependencies only', async () => {
    const pkg = JSON.parse(await readFile(path.resolve('package.json'), 'utf8')) as Record<string, Record<string, string>>;
    for (const section of ['dependencies', 'peerDependencies', 'optionalDependencies']) expect(Object.keys(pkg[section] ?? {}).some((name) => name.startsWith('@yoginetwork/'))).toBe(false);
  });
  it('returns static-audit limitations with injected transport and DNS', async () => {
    const body = new TextEncoder().encode('<!doctype html><html><head><title>Example</title></head><body><main><h1>Example</h1></main></body></html>');
    const transport = { request: async (request: { url: string }) => ({ url: request.url, statusCode: 200, headers: { 'content-type': 'text/html' }, body, ttfbMs: 1 }) };
    const result = await auditSite('https://example.test/', { transport, dnsLookup: async () => ['93.184.216.34'] });
    expect(result.report).toBeDefined();
    expect(result.limitations.join(' ')).toContain('Accessibility and measured performance were not checked');
    expect(new Set(result.report.findings.map((finding: { id: string }) => finding.id)).size).toBe(result.report.findings.length);
  });

  it('prints pages audited and crawl limitations in text output', async () => {
    const output: string[] = [];
    const errors: string[] = [];
    const stream = (sink: string[]) => ({ write: (value: string) => { sink.push(value); return true; } });
    const body = new TextEncoder().encode('<!doctype html><html><head><title>Example</title></head><body><h1>Example</h1></body></html>');
    const code = await runCli(['example.test', '--format', 'text'], {
      stdout: stream(output),
      stderr: stream(errors),
      transport: { request: async (request: { url: string }) => ({ url: request.url, statusCode: 200, headers: { 'content-type': 'text/html' }, body, ttfbMs: 1 }) },
      dnsLookup: async () => ['93.184.216.34'],
    });
    expect(code).toBe(0);
    expect(output.join('')).toContain('Pages audited: 1');
    expect(output.join('')).toContain('Accessibility and measured performance were not checked. Use --browser.');
    expect(errors.join('')).not.toContain('<!doctype');
  });

  it('returns exit code 2 for an invalid URL', async () => {
    const errors: string[] = [];
    const code = await runCli(['not-a-url'], { stderr: { write: (value: string) => { errors.push(value); return true; } } });
    expect(code).toBe(2);
    expect(errors.join('')).toContain('Invalid URL');
  });

  it('prints the read-only notice once in text output', async () => {
    const output: string[] = [];
    const body = new TextEncoder().encode('<!doctype html><html><head><title>Example</title></head><body><h1>Example</h1></body></html>');
    await runCli(['example.test'], {
      stdout: { write: (value: string) => { output.push(value); return true; } },
      stderr: { write: () => true },
      transport: { request: async (request: { url: string }) => ({ url: request.url, statusCode: 200, headers: { 'content-type': 'text/html' }, body, ttfbMs: 1 }) },
      dnsLookup: async () => ['93.184.216.34'],
    });
    expect(output.join('')).toContain('Read-only: this auditor never modifies the website.');
    expect(output.join('').match(/Read-only: this auditor never modifies the website\./g)).toHaveLength(1);
  });

  it('reports the page limit when site crawling finds more pages', async () => {
    const output: string[] = [];
    const body = new TextEncoder().encode('<!doctype html><html><head><title>Example</title></head><body><a href="/about">About</a><a href="/contact">Contact</a></body></html>');
    const code = await runCli(['example.test', '--site', '--max-pages', '1'], {
      stdout: { write: (value: string) => { output.push(value); return true; } },
      stderr: { write: () => true },
      transport: { request: async (request: { url: string }) => ({ url: request.url, statusCode: 200, headers: { 'content-type': 'text/html' }, body, ttfbMs: 1 }) },
      dnsLookup: async () => ['93.184.216.34'],
    });
    expect(code).toBe(0);
    expect(output.join('')).toContain('Stopped at the 1-page limit. More pages were found. Raise --max-pages to audit them.');
  });

  it('reports failed pages without using the old partial wording', async () => {
    const output: string[] = [];
    const body = new TextEncoder().encode('<!doctype html><html><head><title>Example</title></head><body><a href="/missing">Missing</a></body></html>');
    const code = await runCli(['example.test', '--site'], {
      stdout: { write: (value: string) => { output.push(value); return true; } },
      stderr: { write: () => true },
      transport: { request: async (request: { url: string }) => ({ url: request.url, statusCode: request.url.endsWith('/missing') ? 404 : 200, headers: { 'content-type': 'text/html' }, body, ttfbMs: 1 }) },
      dnsLookup: async () => ['93.184.216.34'],
    });
    expect(code).toBe(0);
    expect(output.join('')).toContain('1 of 2 pages could not be fetched.');
    expect(output.join('')).not.toContain('Crawl was partial');
  });

  it('renders text, Markdown, and JSON formats with the requested metadata', async () => {
    const body = new TextEncoder().encode('<!doctype html><html><head><title>Example</title></head><body><img src="/hero.jpg" alt=""></body></html>');
    const transport = { request: async (request: { url: string }) => ({ url: request.url, statusCode: 200, headers: { 'content-type': 'text/html' }, body, ttfbMs: 1 }) };
    const run = async (format: string): Promise<string> => {
      const output: string[] = [];
      await runCli(['example.test', '--format', format], { stdout: { write: (text) => { output.push(text); } }, stderr: { write: () => true }, transport, dnsLookup: async () => ['93.184.216.34'] });
      return output.join('');
    };
    expect(await run('text')).toMatch(/\[(medium|high)\]/);
    expect(await run('md')).toContain('## Limitations');
    const json = JSON.parse(await run('json')) as { limitations: string[]; pagesAudited: number };
    expect(json.limitations).toBeDefined();
    expect(json.pagesAudited).toBe(1);
  });

  it('--help and --version succeed, while bad format and failed sites exit 2', async () => {
    const output: string[] = [];
    const errors: string[] = [];
    const streams = { stdout: { write: (text: string) => { output.push(text); } }, stderr: { write: (text: string) => { errors.push(text); } } };
    expect(await runCli(['--help'], streams)).toBe(0);
    expect(await runCli(['--version'], streams)).toBe(0);
    const packageJson = JSON.parse(await readFile(path.resolve('package.json'), 'utf8')) as { version: string };
    expect(output.join('')).toContain(packageJson.version);
    expect(await runCli(['example.test', '--format', 'bad'], streams)).toBe(2);
    expect(await runCli(['example.test'], { ...streams, transport: { request: async (request: { url: string }) => ({ url: request.url, statusCode: 500, headers: {}, body: new Uint8Array(), ttfbMs: 1 }) }, dnsLookup: async () => ['93.184.216.216'] })).toBe(2);
    expect(errors.join('')).toContain('Invalid --format');
  });

  it('--fail-on low returns 1 and category filtering works', async () => {
    const body = new TextEncoder().encode('<!doctype html><html><head></head><body><img src="/hero.jpg" alt=""></body></html>');
    const transport = { request: async (request: { url: string }) => ({ url: request.url, statusCode: 200, headers: { 'content-type': 'text/html' }, body, ttfbMs: 1 }) };
    const output: string[] = [];
    const options = { stdout: { write: (text: string) => { output.push(text); } }, stderr: { write: () => true }, transport, dnsLookup: async () => ['93.184.216.34'] };
    expect(await runCli(['example.test', '--fail-on', 'low'], options)).toBe(1);
    const result = await auditSite('https://example.test/', { categories: ['technical-seo'], transport, dnsLookup: async () => ['93.184.216.34'] });
    expect(result.report.results?.every((entry) => (entry as { category?: string }).category === 'technical-seo' || (entry as { skipped?: boolean }).skipped)).toBe(true);
    const all = await auditSite('https://example.test/', { transport, dnsLookup: async () => ['93.184.216.34'] });
    expect(all.report.results?.filter((entry) => (entry as { category?: string }).category === 'accessibility').every((entry) => (entry as { skipped?: boolean }).skipped)).toBe(true);
  });

  it('uses whole-site crawling by default and supports --page', async () => {
    const body = new TextEncoder().encode('<html><body><a href="/about">About</a></body></html>');
    const requests: string[] = [];
    const transport = { request: async (request: { url: string }) => { requests.push(request.url); return { url: request.url, statusCode: 200, headers: { 'content-type': 'text/html' }, body, ttfbMs: 1 }; } };
    await auditSite('https://example.test/', { maxPages: 2, transport, dnsLookup: async () => ['93.184.216.34'] });
    expect(requests.filter((url) => !url.endsWith('robots.txt') && !url.endsWith('.xml'))).toContain('https://example.test/about');
    requests.length = 0;
    await runCli(['example.test', '--page'], { stdout: { write: () => true }, stderr: { write: () => true }, transport, dnsLookup: async () => ['93.184.216.34'] });
    expect(requests.filter((url) => !url.endsWith('robots.txt') && !url.endsWith('.xml'))).toEqual(['https://example.test/']);
    expect(await runCli(['example.test', '--page', '--site'], { stdout: { write: () => true }, stderr: { write: () => true } })).toBe(2);
  });

  it('fetches business pages before blog pages and skips blog URLs for local-only audits', async () => {
    const links = ['/contact', ...Array.from({ length: 30 }, (_, index) => `/blog/post-${index + 1}`)];
    const body = new TextEncoder().encode(`<html><body>${links.map((link) => `<a href="${link}">${link}</a>`).join('')}</body></html>`);
    const requests: string[] = [];
    const transport = { request: async (request: { url: string }) => { requests.push(request.url); return { url: request.url, statusCode: 200, headers: { 'content-type': 'text/html' }, body, ttfbMs: 1 }; } };
    await auditSite('https://example.test/', { maxPages: 5, categories: ['technical-seo'], transport, dnsLookup: async () => ['93.184.216.34'] });
    const pages = requests.filter((url) => !/(?:robots\.txt|\.xml)$/.test(url));
    expect(pages.slice(0, 2)).toEqual(['https://example.test/', 'https://example.test/contact']);
    requests.length = 0;
    await auditSite('https://example.test/', { maxPages: 5, categories: ['local-seo'], transport, dnsLookup: async () => ['93.184.216.34'] });
    expect(requests.some((url) => url.includes('/blog/'))).toBe(false);
  });

  it('fetches a contact-us page when only local SEO is selected', async () => {
    const body = new TextEncoder().encode('<html><body><a href="/contact-us">Contact</a></body></html>');
    const requests: string[] = [];
    const transport = { request: async (request: { url: string }) => { requests.push(request.url); return { url: request.url, statusCode: 200, headers: { 'content-type': 'text/html' }, body, ttfbMs: 1 }; } };
    await auditSite('https://example.test/', { categories: ['local-seo'], maxPages: 2, transport, dnsLookup: async () => ['93.184.216.216'] });
    expect(requests).toContain('https://example.test/contact-us');
  });

  it('runs local schema rules and keeps technical findings on article pages', async () => {
    const body = new TextEncoder().encode('<html><head><title>Acme Plumbing</title></head><body><h1>Acme Plumbing</h1><p>123 Main Street, Springfield</p><a href="tel:+14155550100">+1 415 555 0100</a><img src="/hero.jpg" alt=""></body></html>');
    const transport = { request: async (request: { url: string }) => ({ url: request.url, statusCode: 200, headers: { 'content-type': 'text/html' }, body, ttfbMs: 1 }) };
    const local = await auditSite('https://example.test/', { site: false, categories: ['local-seo'], transport, dnsLookup: async () => ['93.184.216.34'] });
    expect(local.report.findings.some((finding) => finding.ruleId === 'local-seo.missing-localbusiness-schema')).toBe(true);
    const technical = await auditSite('https://example.test/blog/post', { site: false, categories: ['technical-seo'], transport, dnsLookup: async () => ['93.184.216.34'] });
    expect(technical.report.findings.some((finding) => finding.ruleId === 'technical-seo.missing-image-alt')).toBe(true);
  });

  it('leaves article phone differences out of local checks, including root BlogPosting pages', async () => {
    const home = '<a href="/story">Story</a>';
    const article = '<script type="application/ld+json">{"@type":"BlogPosting"}</script><script type="application/ld+json">{"@type":"LocalBusiness","telephone":"+19999999999"}</script>';
    const transport = { request: async (request: { url: string }) => ({ url: request.url, statusCode: 200, headers: { 'content-type': 'text/html' }, body: new TextEncoder().encode(request.url.endsWith('/story') ? article : home), ttfbMs: 1 }) };
    const result = await auditSite('https://example.test/', { categories: ['local-seo', 'technical-seo'], transport, dnsLookup: async () => ['93.184.216.34'] });
    expect(result.report.findings.some((finding) => finding.ruleId === 'local-seo.inconsistent-business-phone')).toBe(false);
  });

  it('returns all three business consistency statuses', async () => {
    const audit = (homePhone: string, contactPhone: string) => {
      const phoneLink = (phone: string) => (phone ? `<a href="tel:${phone}">${phone}</a>` : '');
      const home = `<html><body><h1>Acme</h1><a href="/contact">Contact</a>${phoneLink(homePhone)}</body></html>`;
      const contact = `<html><body><h1>Contact</h1>${phoneLink(contactPhone)}</body></html>`;
      const transport = {
        request: async (request: { url: string }) => ({
          url: request.url,
          statusCode: 200,
          headers: { 'content-type': 'text/html' },
          body: new TextEncoder().encode(request.url.endsWith('/contact') ? contact : home),
          ttfbMs: 1,
        }),
      };
      return auditSite('https://example.test/', { categories: ['local-seo'], transport, dnsLookup: async () => ['93.184.216.34'] });
    };
    const same = await audit('+14155550100', '+14155550100');
    expect(same.businessConsistency?.phone).toEqual({ status: 'consistent', pagesCompared: 2 });
    const different = await audit('+14155550100', '+14155550199');
    expect(different.businessConsistency?.phone).toEqual({ status: 'inconsistent', pagesCompared: 2 });
    const single = await audit('+14155550100', '');
    expect(single.businessConsistency?.phone).toEqual({ status: 'not enough data', pagesCompared: 1 });
  }, 20_000);
});
