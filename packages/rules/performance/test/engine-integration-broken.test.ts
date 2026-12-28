import { describe, expect, it } from 'vitest';
import type { LighthouseAuditEvidence } from '../src/index.js';
import { createPerformanceEngine } from '../src/index.js';
import { lighthouseReport, makeData, makePage, makeResource } from './fixtures.js';

const brokenAudits: Record<string, LighthouseAuditEvidence> = {
  'render-blocking-resources': {
    id: 'render-blocking-resources',
    score: 0,
    details: { items: [{ url: 'https://acme.example/theme.css', wastedMs: 400 }] },
  },
  'unused-javascript': {
    id: 'unused-javascript',
    score: 0,
    details: { items: [{ url: 'https://acme.example/vendor.js', wastedBytes: 80_000 }] },
  },
  'unused-css-rules': {
    id: 'unused-css-rules',
    score: 0,
    details: { items: [{ url: 'https://acme.example/theme.css', wastedBytes: 40_000 }] },
  },
  'mainthread-work-breakdown': { id: 'mainthread-work-breakdown', score: 0, numericValue: 9000 },
  'long-tasks': {
    id: 'long-tasks',
    score: 0,
    details: { items: Array.from({ length: 6 }, () => ({ duration: 120 })) },
  },
  'font-display': { id: 'font-display', score: 0 },
  'lcp-lazy-loaded': { id: 'lcp-lazy-loaded', score: 0 },
  'dom-size': { id: 'dom-size', score: 0, numericValue: 1800 },
};

describe('performance findings on a broken page', () => {
  it('reports confirmed measurements and heuristic warnings together', async () => {
    const page = makePage({
      server: { url: 'https://acme.example/', ttfbMs: 2200 },
      redirect: {
        chain: [
          { url: 'http://acme.example/', statusCode: 301, durationMs: 300 },
          { url: 'https://acme.example/', statusCode: 301, durationMs: 300 },
        ],
      },
      resources: [
        makeResource({ contentEncoding: null, cacheControl: null, transferSizeBytes: 900_000 }),
        makeResource({
          url: 'https://acme.example/hero.jpg',
          type: 'image',
          contentType: 'image/jpeg',
          contentEncoding: 'identity',
          transferSizeBytes: 900_000,
          naturalWidth: 2400,
          naturalHeight: 1200,
          renderedWidth: 300,
          renderedHeight: 150,
          hasWidthAttribute: false,
          hasHeightAttribute: false,
        }),
        makeResource({
          url: 'https://cdn.example/font.woff2',
          type: 'font',
          contentType: 'font/woff2',
          thirdParty: true,
          durationMs: 900,
          fontDisplay: 'block',
        }),
      ],
      metrics: { source: 'lighthouse', device: 'mobile', lcpMs: 5200, cls: 0.4, tbtMs: 900, fcpMs: 4200, speedIndexMs: 6000 },
      field: { source: 'field', device: 'mobile', inpP75Ms: 700, inpSamples: 400 },
      lighthouse: { ...lighthouseReport(brokenAudits), performanceScore: 0.35 },
    });

    const report = await createPerformanceEngine().run({
      target: { url: page.url },
      data: { performance: makeData({ pages: [page] }) },
    });

    const ruleIds = report.findings.map((finding) => finding.ruleId);
    expect(ruleIds).toEqual(expect.arrayContaining([
      'performance.slow-server-response',
      'performance.missing-compression',
      'performance.missing-caching',
      'performance.redirect-overhead',
      'performance.excessive-javascript',
      'performance.excessive-image-bytes',
      'performance.slow-third-party',
      'performance.oversized-images',
      'performance.missing-image-dimensions',
      'performance.poor-lcp',
      'performance.poor-cls',
      'performance.high-tbt',
      'performance.slow-fcp',
      'performance.high-speed-index',
      'performance.low-lighthouse-score',
      'performance.poor-inp',
      'performance.render-blocking-resources',
      'performance.unused-javascript',
      'performance.unused-css',
      'performance.main-thread-work',
      'performance.long-tasks',
      'performance.inefficient-font-loading',
      'performance.delayed-lcp-discovery',
      'performance.excessive-dom-size',
    ]));
    expect(report.findings.some((finding) => finding.classification === 'confirmed')).toBe(true);
    expect(report.findings.some((finding) => finding.classification === 'heuristic')).toBe(true);
    expect(report.summary.rulesErrored).toBe(0);
    expect(report.findings.every((finding) => finding.evidence.length > 0)).toBe(true);
    expect(report.findings.every((finding) => finding.recommendation !== undefined)).toBe(true);
    expect(ruleIds.every((ruleId) => ruleId.startsWith('performance.'))).toBe(true);
  });
});
