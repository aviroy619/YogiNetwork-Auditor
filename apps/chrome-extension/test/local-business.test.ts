import { describe, expect, it } from 'vitest';
import type { BrowserPerformanceEvidence } from '@yoginetwork/browser-dom';
import { runPageAudit } from '../src/audit/run-audit.js';
import type { PageCapture } from '../src/audit/page-capture.js';
import { businessImpactFor } from '../src/report/impact.js';

const EMPTY_PERFORMANCE: BrowserPerformanceEvidence = {
  navigation: null,
  paint: { firstPaintMs: null, firstContentfulPaintMs: null },
  resources: [],
  resourceCount: 0,
  resourcesTruncated: false,
};

describe('businessImpactFor', () => {
  it('explains local-SEO findings in customer terms', () => {
    expect(businessImpactFor('local-seo.invalid-click-to-call')).toContain('call the business');
  });

  it('returns null for rules without a business explanation', () => {
    expect(businessImpactFor('performance.lcp-slow')).toBeNull();
  });
});

describe('local business checks on a page', () => {
  it('reports local-SEO findings for a page with no business details', async () => {
    const capture: PageCapture = {
      url: 'https://example.test/',
      viewport: { name: 'desktop', width: 1366, height: 768 },
      capturedAt: '2026-01-01T00:00:00.000Z',
      renderedHtml:
        '<!doctype html><html lang="en"><head><title>Welcome</title></head>' +
        '<body><main><p>We help people.</p></main></body></html>',
      renderedHtmlTruncated: false,
      performance: EMPTY_PERFORMANCE,
    };

    const report = await runPageAudit({ capture, axe: null });
    const localFindings = report.findings.filter((finding) => finding.ruleId.startsWith('local-seo.'));

    expect(localFindings.length).toBeGreaterThan(0);
  });
});
