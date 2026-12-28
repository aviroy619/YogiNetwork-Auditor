import { describe, expect, it } from 'vitest';
import { createPerformanceEngine, performanceRules } from '../src/index.js';
import { makeData, makePage } from './fixtures.js';

describe('performance rules integration', () => {
  it('registers the 28 performance rules with unique ids', () => {
    expect(performanceRules).toHaveLength(28);
    const ids = performanceRules.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(28);
    expect(ids.every((id) => id.startsWith('performance.'))).toBe(true);
    expect(performanceRules.every((rule) => rule.category === 'performance')).toBe(true);
  });

  it('passes a healthy page without findings', async () => {
    const report = await createPerformanceEngine().run({
      target: { url: 'https://acme.example/' },
      data: { performance: makeData() },
    });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesExecuted).toBe(28);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('returns no findings when no performance data was collected', async () => {
    const report = await createPerformanceEngine().run({ target: { url: 'https://acme.example/' } });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('applies custom thresholds through the engine', async () => {
    const report = await createPerformanceEngine({ config: { lcpMs: 4000 } }).run({
      target: { url: 'https://acme.example/' },
      data: {
        performance: makeData({
          pages: [makePage({ metrics: { source: 'lighthouse', device: 'mobile', lcpMs: 3200 } })],
        }),
      },
    });
    expect(report.findings.some((finding) => finding.ruleId === 'performance.poor-lcp')).toBe(false);
  });
});
