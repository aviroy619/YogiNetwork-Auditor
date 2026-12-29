import type { AuditReport, AuditRule, Finding } from '@yoginetwork/contracts';
import { AuditEngine } from '@yoginetwork/core';
import type {
  LighthouseAuditEvidence,
  LighthouseReportEvidence,
  PagePerformanceEvidence,
  PerformanceData,
  ResourceEvidence,
} from '../src/index.js';

function passingAudit(id: string): LighthouseAuditEvidence {
  return { id, score: 1, details: { items: [] } };
}

export const HEALTHY_LIGHTHOUSE: LighthouseReportEvidence = {
  lighthouseVersion: '12.0.0',
  formFactor: 'mobile',
  throttlingMethod: 'simulate',
  fetchTime: '2026-01-01T00:00:00.000Z',
  performanceScore: 0.97,
  audits: {
    'render-blocking-resources': passingAudit('render-blocking-resources'),
    'unused-javascript': passingAudit('unused-javascript'),
    'unused-css-rules': passingAudit('unused-css-rules'),
    'mainthread-work-breakdown': { id: 'mainthread-work-breakdown', score: 1, numericValue: 1200 },
    'long-tasks': passingAudit('long-tasks'),
    'font-display': { id: 'font-display', score: 1 },
    'lcp-lazy-loaded': { id: 'lcp-lazy-loaded', score: 1 },
    'prioritize-lcp-image': passingAudit('prioritize-lcp-image'),
    'dom-size': { id: 'dom-size', score: 1, numericValue: 420 },
  },
};

export function lighthouseReport(
  audits: Record<string, LighthouseAuditEvidence>,
): LighthouseReportEvidence {
  return {
    lighthouseVersion: '12.0.0',
    formFactor: 'mobile',
    throttlingMethod: 'simulate',
    fetchTime: '2026-01-01T00:00:00.000Z',
    performanceScore: 0.95,
    audits,
  };
}

export function makeResource(overrides: Partial<ResourceEvidence> = {}): ResourceEvidence {
  return {
    url: 'https://acme.example/app.js',
    type: 'script',
    transferSizeBytes: 120_000,
    contentType: 'application/javascript',
    contentEncoding: 'br',
    cacheControl: 'public, max-age=31536000, immutable',
    headersRead: true,
    durationMs: 80,
    thirdParty: false,
    ...overrides,
  };
}

export function makePage(overrides: Partial<PagePerformanceEvidence> = {}): PagePerformanceEvidence {
  return {
    url: 'https://acme.example/',
    context: {
      source: 'browser',
      device: 'mobile',
      viewport: { width: 390, height: 844 },
      conditions: 'cold-load, throttled',
      capturedAt: '2026-01-01T00:00:00.000Z',
    },
    server: { url: 'https://acme.example/', ttfbMs: 180, statusCode: 200 },
    redirect: { chain: [], totalDurationMs: 0 },
    resources: [
      makeResource(),
      makeResource({
        url: 'https://acme.example/style.css',
        type: 'stylesheet',
        transferSizeBytes: 20_000,
        contentType: 'text/css',
        durationMs: 40,
      }),
      makeResource({
        url: 'https://acme.example/hero.jpg',
        type: 'image',
        transferSizeBytes: 150_000,
        contentType: 'image/jpeg',
        contentEncoding: 'identity',
        durationMs: 120,
        naturalWidth: 600,
        naturalHeight: 300,
        renderedWidth: 400,
        renderedHeight: 200,
        hasWidthAttribute: true,
        hasHeightAttribute: true,
      }),
    ],
    metrics: {
      source: 'lighthouse',
      device: 'mobile',
      lcpMs: 1800,
      cls: 0.02,
      tbtMs: 120,
      fcpMs: 1200,
      speedIndexMs: 2000,
    },
    field: { source: 'field', device: 'mobile', inpP75Ms: 150, inpSamples: 500, conditions: 'real-user' },
    lighthouse: HEALTHY_LIGHTHOUSE,
    ...overrides,
  };
}

export function makeData(overrides: Partial<PerformanceData> = {}): PerformanceData {
  return { pages: [makePage()], ...overrides };
}

export async function runRule(rule: AuditRule, data: PerformanceData): Promise<AuditReport> {
  const engine = new AuditEngine();
  engine.register(rule);
  return engine.run({ target: { url: 'https://acme.example/' }, data: { performance: data } });
}

export async function findingsFor(rule: AuditRule, data: PerformanceData): Promise<Finding[]> {
  return (await runRule(rule, data)).findings;
}

export const pageOnly = (overrides: Partial<PagePerformanceEvidence> = {}) =>
  makeData({ pages: [makePage(overrides)] });
