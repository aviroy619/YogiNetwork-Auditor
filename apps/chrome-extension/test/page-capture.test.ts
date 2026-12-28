import { describe, expect, it } from 'vitest';
import type { BrowserPerformanceEvidence } from '@yoginetwork/browser-dom';
import { buildPagePerformance, createRenderedPageReport, type PageCapture } from '../src/audit/page-capture.js';

const BASE: PageCapture = {
  url: 'https://example.test/contact',
  viewport: { name: 'mobile', width: 390, height: 844 },
  capturedAt: '2026-01-01T00:00:00.000Z',
  renderedHtml: '<html><head><title>Contact</title></head><body><main>Hi</main></body></html>',
  renderedHtmlTruncated: false,
  performance: {
    navigation: {
      ttfbMs: 120,
      domContentLoadedMs: 300,
      loadEventMs: 500,
      durationMs: 520,
      transferSizeBytes: 2048,
      encodedBodySizeBytes: 1800,
      decodedBodySizeBytes: 5000,
    },
    paint: { firstPaintMs: 200, firstContentfulPaintMs: 240 },
    resources: [],
    resourceCount: 0,
    resourcesTruncated: false,
  } satisfies BrowserPerformanceEvidence,
};

describe('createRenderedPageReport', () => {
  it('wraps the rendered page as a single completed page with its html', () => {
    const report = createRenderedPageReport(BASE);
    expect(report.mode).toBe('single');
    expect(report.status).toBe('completed');
    expect(report.startOrigin).toBe('https://example.test');
    expect(report.pages).toHaveLength(1);
    expect(report.pages[0]?.html).toBe(BASE.renderedHtml);
    expect(report.pages[0]?.statusCode).toBeNull();
    expect(report.pages[0]?.ttfbMs).toBe(120);
  });
});

describe('buildPagePerformance', () => {
  it('labels measurements as browser lab data for the viewport device', () => {
    const evidence = buildPagePerformance(BASE);
    expect(evidence.context?.source).toBe('browser');
    expect(evidence.context?.device).toBe('mobile');
    expect(evidence.metrics).toEqual({ source: 'browser', device: 'mobile', fcpMs: 240, lcpMs: null, cls: null });
    expect(evidence.server?.ttfbMs).toBe(120);
  });

  it('records no metrics when the browser reported no paint timing', () => {
    const evidence = buildPagePerformance({
      ...BASE,
      performance: { ...BASE.performance, paint: { firstPaintMs: null, firstContentfulPaintMs: null } },
    });
    expect(evidence.metrics).toBeNull();
  });
  it('passes measured LCP and CLS through as browser observations', () => {
    const evidence = buildPagePerformance({ ...BASE, performance: { ...BASE.performance, lcpMs: 1800, cls: 0.04 } });
    expect(evidence.metrics?.lcpMs).toBe(1800);
    expect(evidence.metrics?.cls).toBe(0.04);
  });
});
