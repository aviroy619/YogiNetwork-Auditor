import { describe, expect, it } from 'vitest';
import { normalizePsi } from '../src/normalize.js';

describe('PSI normalization', () => {
  it('keeps all four genuine Lighthouse scores and never substitutes TBT for INP', () => {
    const raw = { lighthouseResult: { fetchTime: '2026-01-01T00:00:00Z', categories: {
      performance: { score: .94, auditRefs: [{ id: 'unused-css-rules' }] }, accessibility: { score: .83, auditRefs: [] }, seo: { score: .72, auditRefs: [] }, 'best-practices': { score: .66, auditRefs: [] },
    }, audits: { 'total-blocking-time': { numericValue: 233 }, 'unused-css-rules': { title: 'Unused CSS', score: .4, details: { overallSavingsMs: 120 } } } } };
    const mobile = normalizePsi(raw, 'https://example.com/', 'mobile');
    const desktop = normalizePsi(raw, 'https://example.com/', 'desktop');
    expect(mobile.scores).toEqual({ performance: 94, accessibility: 83, seo: 72, 'best-practices': 66 });
    expect(mobile.metrics['tbtMs']).toBe(233);
    expect(mobile.fieldInpMs).toBeNull();
    expect(mobile.findings[0]?.category).toEqual(['performance']);
    expect(desktop.strategy).toBe('desktop');
  });
});
