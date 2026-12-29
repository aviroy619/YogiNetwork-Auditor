import { describe, expect, it, vi } from 'vitest';
import { auditSite } from '../src/index.js';

const runBrowserAudit = vi.fn();
const selectBrowserAuditTargets = vi.fn((crawl: { startUrl: string }) => [{ url: crawl.startUrl }]);
const runAxeOnPage = vi.fn();

vi.mock('@yoginetwork/browser', () => ({ runBrowserAudit, selectBrowserAuditTargets }));
vi.mock('@yoginetwork/axe/node', () => ({ runAxeOnPage }));

function transport() {
  const body = new TextEncoder().encode('<!doctype html><html><head><title>Example</title></head><body><h1>Example</h1></body></html>');
  return {
    request: async (request: { url: string }) => ({
      url: request.url,
      statusCode: 200,
      headers: { 'content-type': 'text/html' },
      body,
      ttfbMs: 1,
    }),
  };
}

function renderedPage(status: 'audited' | 'failed', url: string) {
  return {
    status,
    url,
    finalUrl: url,
    error: status === 'failed' ? 'browser failure' : undefined,
    viewports: [{ axe: { status: 'completed', results: { violations: [] } } }],
  };
}

describe('browser audit integration', () => {
  it('passes the capped targets and axe dependency and counts only audited pages', async () => {
    const signal = new AbortController().signal;
    const auditedUrl = 'https://example.test/';
    runBrowserAudit.mockResolvedValueOnce({
      status: 'partial',
      pages: [renderedPage('audited', auditedUrl), renderedPage('failed', 'https://example.test/about')],
      auditData: { conversion: {}, tracking: {}, performance: {} },
      limitations: [],
    });
    const result = await auditSite(auditedUrl, { browser: true, maxPages: 100, signal, transport: transport(), dnsLookup: async () => ['93.184.216.34'] });
    expect(selectBrowserAuditTargets).toHaveBeenCalledWith(expect.anything(), { maxPages: 5 });
    expect(runBrowserAudit).toHaveBeenCalledWith(
      expect.objectContaining({ targets: expect.anything(), maxPages: 1, axe: { enabled: true }, signal }),
      { runAxe: runAxeOnPage },
    );
    expect(result.pagesAudited).toBe(1);
    expect(result.report.results?.some((entry) => (entry as { category?: string; skipped?: boolean }).category === 'accessibility' && (entry as { skipped?: boolean }).skipped)).toBe(false);
  });

  it('reports the missing Playwright package and Chromium executable distinctly', async () => {
    const missing = Object.assign(new Error('module missing'), { code: 'ERR_MODULE_NOT_FOUND' });
    runBrowserAudit.mockRejectedValueOnce(missing);
    await expect(auditSite('https://example.test/', { browser: true, transport: transport(), dnsLookup: async () => ['93.184.216.34'] })).rejects.toThrow('npm install -D playwright');

    runBrowserAudit.mockRejectedValueOnce(new Error("Executable doesn't exist at C:\\x"));
    await expect(auditSite('https://example.test/', { browser: true, transport: transport(), dnsLookup: async () => ['93.184.216.34'] })).rejects.toThrow('npx playwright install chromium');
  });
});
