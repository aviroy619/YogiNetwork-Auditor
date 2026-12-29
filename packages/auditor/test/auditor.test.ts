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
    expect(result.limitations.join(' ')).toContain('accessibility and measured performance were not checked');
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
});
