import { describe, expect, it } from 'vitest';
import {
  createHighSpeedIndexRule,
  createHighTbtRule,
  createLowLighthouseScoreRule,
  createPoorClsRule,
  createPoorInpRule,
  createPoorLcpRule,
  createSlowFcpRule,
  resolvePerformanceConfig,
} from '../src/index.js';
import { findingsFor, pageOnly } from './fixtures.js';

const config = resolvePerformanceConfig();

const metrics = (overrides: Record<string, unknown>) => ({
  source: 'browser' as const,
  device: 'mobile' as const,
  ...overrides,
});

describe('lab metric rules', () => {
  it('report poor LCP/CLS/TBT/FCP/Speed Index as confirmed measurements', async () => {
    const cases = [
      [createPoorLcpRule(config), { lcpMs: 4000 }],
      [createPoorClsRule(config), { cls: 0.35 }],
      [createHighTbtRule(config), { tbtMs: 700 }],
      [createSlowFcpRule(config), { fcpMs: 3000 }],
      [createHighSpeedIndexRule(config), { speedIndexMs: 5200 }],
    ] as const;

    for (const [rule, values] of cases) {
      const findings = await findingsFor(rule, pageOnly({ metrics: metrics(values) }));
      expect(findings).toHaveLength(1);
      expect(findings[0]?.classification).toBe('confirmed');
      expect(findings[0]?.evidence.some((item) => item.value === 'browser')).toBe(true);
      expect(findings[0]?.evidence.some((item) => item.value === 'mobile')).toBe(true);
      expect(findings[0]?.evidence.some((item) => item.value === 'lab/browser measurement')).toBe(true);
    }
  });

  it('passes the healthy fixture and skips uncollected metrics', async () => {
    for (const rule of [
      createPoorLcpRule(config),
      createPoorClsRule(config),
      createHighTbtRule(config),
      createSlowFcpRule(config),
      createHighSpeedIndexRule(config),
    ]) {
      expect(await findingsFor(rule, pageOnly())).toEqual([]);
      expect(await findingsFor(rule, pageOnly({ metrics: undefined }))).toEqual([]);
    }
  });

  it('honours custom thresholds', async () => {
    const relaxed = resolvePerformanceConfig({ lcpMs: 5000 });
    expect(await findingsFor(createPoorLcpRule(relaxed), pageOnly({
      metrics: metrics({ lcpMs: 4000 }),
    }))).toEqual([]);
  });

  it('accepts Lighthouse-sourced metrics and states the source', async () => {
    const findings = await findingsFor(createPoorLcpRule(config), pageOnly({
      metrics: { source: 'lighthouse', device: 'desktop', lcpMs: 4200 },
    }));
    expect(findings[0]?.evidence.some((item) => item.value === 'lighthouse')).toBe(true);
    expect(findings[0]?.evidence.some((item) => item.value === 'desktop')).toBe(true);
  });
});

describe('performance.low-lighthouse-score', () => {
  it('reports a low locally executed Lighthouse score', async () => {
    const findings = await findingsFor(createLowLighthouseScoreRule(config), pageOnly({
      lighthouse: { performanceScore: 0.4, formFactor: 'mobile', throttlingMethod: 'simulate' },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[0]?.evidence.some((item) => item.value === 'lighthouse')).toBe(true);
  });

  it('passes good scores and skips missing reports', async () => {
    expect(await findingsFor(createLowLighthouseScoreRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createLowLighthouseScoreRule(config), pageOnly({ lighthouse: undefined }))).toEqual([]);
    expect(await findingsFor(createLowLighthouseScoreRule(config), pageOnly({
      lighthouse: { performanceScore: null },
    }))).toEqual([]);
  });
});

describe('performance.poor-inp', () => {
  it('reports poor field INP with enough samples', async () => {
    const findings = await findingsFor(createPoorInpRule(config), pageOnly({
      field: { source: 'field', device: 'mobile', inpP75Ms: 500, inpSamples: 500 },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.value === 'field (real-user)')).toBe(true);
    expect(findings[0]?.evidence.some((item) => item.value === 'field/real-user measurement')).toBe(true);
  });

  it('never uses lab metrics for INP and ignores invalid sample counts', async () => {
    expect(await findingsFor(createPoorInpRule(config), pageOnly({
      field: undefined,
      metrics: metrics({ tbtMs: 900 }),
    }))).toEqual([]);

    expect(await findingsFor(createPoorInpRule(config), pageOnly({
      field: { source: 'field', inpP75Ms: 900, inpSamples: 10 },
    }))).toEqual([]);

    expect(await findingsFor(createPoorInpRule(config), pageOnly({
      field: { source: 'field', inpP75Ms: 900, inpSamples: undefined },
    }))).toEqual([]);
  });

  it('passes good INP and honours custom thresholds', async () => {
    expect(await findingsFor(createPoorInpRule(config), pageOnly())).toEqual([]);
    const relaxed = resolvePerformanceConfig({ inpMs: 600 });
    expect(await findingsFor(createPoorInpRule(relaxed), pageOnly({
      field: { source: 'field', inpP75Ms: 500, inpSamples: 500 },
    }))).toEqual([]);
  });
});
