import { describe, expect, it } from 'vitest';
import {
  createRedirectOverheadRule,
  createSlowServerResponseRule,
  resolvePerformanceConfig,
} from '../src/index.js';
import { findingsFor, pageOnly } from './fixtures.js';

const config = resolvePerformanceConfig();

describe('performance.slow-server-response', () => {
  it('reports slow TTFB with measurement context', async () => {
    const findings = await findingsFor(createSlowServerResponseRule(config), pageOnly({
      server: { url: 'https://acme.example/', ttfbMs: 1400, statusCode: 200 },
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.value === 'mobile')).toBe(true);
    expect(findings[0]?.evidence.some((item) => item.value === 'http')).toBe(true);
  });

  it('passes fast responses and skips uncollected timings', async () => {
    expect(await findingsFor(createSlowServerResponseRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createSlowServerResponseRule(config), pageOnly({ server: undefined }))).toEqual([]);
    expect(await findingsFor(createSlowServerResponseRule(config), pageOnly({ server: { url: 'x' } }))).toEqual([]);
  });

  it('honours a custom threshold', async () => {
    const relaxed = resolvePerformanceConfig({ serverResponseMs: 2000 });
    expect(await findingsFor(createSlowServerResponseRule(relaxed), pageOnly({
      server: { url: 'https://acme.example/', ttfbMs: 1400 },
    }))).toEqual([]);
  });
});

describe('performance.redirect-overhead', () => {
  const chain = [
    { url: 'http://acme.example/', statusCode: 301, durationMs: 250 },
    { url: 'https://www.acme.example/', statusCode: 301, durationMs: 250 },
  ];

  it('reports slow or multi-hop redirects', async () => {
    const findings = await findingsFor(createRedirectOverheadRule(config), pageOnly({
      redirect: { chain, totalDurationMs: 500 },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('passes a single fast redirect and uncollected redirect data', async () => {
    expect(await findingsFor(createRedirectOverheadRule(config), pageOnly({
      redirect: { chain: [chain[0]!], totalDurationMs: 120 },
    }))).toEqual([]);
    expect(await findingsFor(createRedirectOverheadRule(config), pageOnly({ redirect: undefined }))).toEqual([]);
  });

  it('derives duration from hop timings', async () => {
    const findings = await findingsFor(createRedirectOverheadRule(config), pageOnly({
      redirect: { chain },
    }));
    expect(findings[0]?.evidence.some((item) => item.value === '500 ms')).toBe(true);
  });
});
