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
    expect(output.join('')).toContain('0.1.0');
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
});
