import { describe, expect, it } from 'vitest';
import { normalizeAxeResults } from '@yoginetwork/axe';
import type { BrowserPerformanceEvidence } from '@yoginetwork/browser-dom';
import { runPageAudit, runPageAuditDetailed } from '../src/audit/run-audit.js';
import { TOTAL_CHECKS } from '../src/popup/popup.js';
import type { PageCapture } from '../src/audit/page-capture.js';

const URL = 'https://example.test/contact';

const RAW_AXE = {
  violations: [
    {
      id: 'image-alt',
      impact: 'critical',
      tags: ['wcag2a', 'wcag111'],
      help: 'Images must have alternate text',
      helpUrl: 'https://dequeuniversity.com/rules/axe/image-alt',
      nodes: [{ target: ['img.hero'], html: '<img class="hero">', failureSummary: 'Element has no alt attribute' }],
    },
  ],
  passes: [],
  incomplete: [],
  inapplicable: [],
};

const EMPTY_PERFORMANCE: BrowserPerformanceEvidence = {
  navigation: null,
  paint: { firstPaintMs: null, firstContentfulPaintMs: null },
  resources: [],
  resourceCount: 0,
  resourcesTruncated: false,
};

const CAPTURE: PageCapture = {
  url: URL,
  viewport: { name: 'desktop', width: 1366, height: 768 },
  capturedAt: '2026-01-01T00:00:00.000Z',
  renderedHtml:
    '<!doctype html><html lang="en"><head><title>Contact us</title>' +
    '<meta name="description" content="Call us today"></head>' +
    '<body><main><h1>Contact</h1><p>Visit us.</p></main></body></html>',
  renderedHtmlTruncated: false,
  performance: EMPTY_PERFORMANCE,
};

const PAGE_CATEGORIES = ['local-seo', 'technical-seo', 'structured-data', 'performance', 'accessibility', 'analytics'];

describe('runPageAudit', () => {
  it('turns normalized axe violations into accessibility findings for the page', async () => {
    const axe = normalizeAxeResults(RAW_AXE, {
      tags: [],
      includeHtml: false,
      maxResultsPerBucket: 200,
      maxNodesPerResult: 50,
      timeoutMs: 30_000,
    }).results;

    const report = await runPageAudit({ capture: CAPTURE, axe });

    const accessibility = report.findings.filter((finding) => finding.category === 'accessibility');
    expect(accessibility.length).toBeGreaterThan(0);
    expect(report.summary.totalFindings).toBe(report.findings.length);
  });

  it('runs only page-scoped categories and reports the target url', async () => {
    const report = await runPageAudit({ capture: CAPTURE, axe: null });

    expect(report.target.url).toBe(URL);
    expect(report.findings.every((finding) => PAGE_CATEGORIES.includes(finding.category))).toBe(true);
    expect(report.findings.filter((finding) => finding.category === 'accessibility')).toHaveLength(0);
    expect(report.summary.rulesRegistered).toBe(TOTAL_CHECKS);
  });

  it('still completes when the page has no navigation timing', async () => {
    const report = await runPageAudit({ capture: CAPTURE, axe: null });
    expect(report.results.length).toBeGreaterThan(0);
    expect(report.results.some((result) => result.status === 'error')).toBe(false);
  });

  it('does not require business details or LocalBusiness schema on an arbitrary page', async () => {
    const report = await runPageAudit({ capture: CAPTURE, axe: null });
    expect(report.findings.filter((finding) => finding.ruleId.startsWith('local-seo.missing-'))).toHaveLength(0);
  });
  it('reports a malformed email contact link on the active page', async () => {
    const capture = { ...CAPTURE, renderedHtml: CAPTURE.renderedHtml.replace('</main>', '<a href="mailto:broken">Email</a></main>') };
    const report = await runPageAudit({ capture, axe: null });
    expect(report.findings.some((finding) => finding.ruleId === 'local-seo.invalid-email-link')).toBe(true);
  });
  it('does not classify a general site name alone as a local business', async () => {
    const capture = { ...CAPTURE, renderedHtml: CAPTURE.renderedHtml.replace('</head>', '<meta property="og:site_name" content="Example News"></head>') };
    expect((await runPageAuditDetailed({ capture, axe: null })).localBusinessApplicable).toBe(false);
  });
});
