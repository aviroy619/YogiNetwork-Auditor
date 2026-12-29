import { describe, expect, it } from 'vitest';
import { parseArguments } from '../src/cli.js';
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
    const response = { status: 200, headers: { 'content-type': 'text/html' }, body: '<!doctype html><html><head><title>Example</title></head><body><main><h1>Example</h1></main></body></html>' };
    const result = await auditSite('https://example.test/', { transport: async () => response, dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }] } as never);
    expect(result.report).toBeDefined();
    expect(result.limitations.join(' ')).toContain('accessibility and measured performance were not checked');
    expect(new Set(result.report.findings.map((finding: { id: string }) => finding.id)).size).toBe(result.report.findings.length);
  });
});
