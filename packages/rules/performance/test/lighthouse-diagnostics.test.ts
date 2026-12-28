import { describe, expect, it } from 'vitest';
import {
  createDomSizeRule,
  createLongTasksRule,
  createMainThreadWorkRule,
  delayedLcpDiscoveryRule,
  inefficientFontLoadingRule,
  resolvePerformanceConfig,
} from '../src/index.js';
import { findingsFor, lighthouseReport, makeResource, pageOnly } from './fixtures.js';

const config = resolvePerformanceConfig();

describe('main thread and long tasks', () => {
  it('reports excessive main-thread work', async () => {
    const findings = await findingsFor(createMainThreadWorkRule(config), pageOnly({
      lighthouse: lighthouseReport({
        'mainthread-work-breakdown': { id: 'mainthread-work-breakdown', score: 0, numericValue: 8000 },
      }),
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.value === '8000 ms')).toBe(true);
  });

  it('passes acceptable main-thread work', async () => {
    expect(await findingsFor(createMainThreadWorkRule(config), pageOnly())).toEqual([]);
  });

  it('reports too many long tasks', async () => {
    const items = Array.from({ length: 5 }, () => ({ duration: 120 }));
    const findings = await findingsFor(createLongTasksRule(config), pageOnly({
      lighthouse: lighthouseReport({
        'long-tasks': { id: 'long-tasks', score: 0, details: { items } },
      }),
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.value === '600 ms')).toBe(true);
  });

  it('passes few long tasks', async () => {
    expect(await findingsFor(createLongTasksRule(config), pageOnly({
      lighthouse: lighthouseReport({
        'long-tasks': { id: 'long-tasks', score: 0, details: { items: [{ duration: 120 }] } },
      }),
    }))).toEqual([]);
  });
});

describe('font loading', () => {
  it('uses the Lighthouse font-display audit when present', async () => {
    const findings = await findingsFor(inefficientFontLoadingRule, pageOnly({
      lighthouse: lighthouseReport({
        'font-display': { id: 'font-display', score: 0, displayValue: 'Fonts block text rendering' },
      }),
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('falls back to HTTP/CSS font-display values without a report', async () => {
    const findings = await findingsFor(inefficientFontLoadingRule, pageOnly({
      lighthouse: undefined,
      resources: [makeResource({ type: 'font', contentType: 'font/woff2', fontDisplay: 'block' })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.value === 'http')).toBe(true);
  });

  it('passes efficient fonts and skips uncollected font-display', async () => {
    expect(await findingsFor(inefficientFontLoadingRule, pageOnly({
      lighthouse: undefined,
      resources: [makeResource({ type: 'font', contentType: 'font/woff2', fontDisplay: 'swap' })],
    }))).toEqual([]);
    expect(await findingsFor(inefficientFontLoadingRule, pageOnly({
      lighthouse: undefined,
      resources: [makeResource({ type: 'font', contentType: 'font/woff2', fontDisplay: null })],
    }))).toEqual([]);
    expect(await findingsFor(inefficientFontLoadingRule, pageOnly())).toEqual([]);
  });
});

describe('LCP discovery and DOM size', () => {
  it('reports lazy-loaded or non-prioritised LCP images', async () => {
    const lazy = await findingsFor(delayedLcpDiscoveryRule, pageOnly({
      lighthouse: lighthouseReport({ 'lcp-lazy-loaded': { id: 'lcp-lazy-loaded', score: 0 } }),
    }));
    expect(lazy).toHaveLength(1);

    const priority = await findingsFor(delayedLcpDiscoveryRule, pageOnly({
      lighthouse: lighthouseReport({
        'prioritize-lcp-image': {
          id: 'prioritize-lcp-image',
          score: 0,
          details: { items: [{ url: 'https://acme.example/hero.jpg' }] },
        },
      }),
    }));
    expect(priority).toHaveLength(1);
  });

  it('passes good LCP discovery and skips missing audits', async () => {
    expect(await findingsFor(delayedLcpDiscoveryRule, pageOnly())).toEqual([]);
    expect(await findingsFor(delayedLcpDiscoveryRule, pageOnly({ lighthouse: undefined }))).toEqual([]);
  });

  it('reports excessive DOM size and honours thresholds', async () => {
    const findings = await findingsFor(createDomSizeRule(config), pageOnly({
      lighthouse: lighthouseReport({ 'dom-size': { id: 'dom-size', score: 0, numericValue: 1500 } }),
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');

    const relaxed = resolvePerformanceConfig({ domSizeNodes: 2000 });
    expect(await findingsFor(createDomSizeRule(relaxed), pageOnly({
      lighthouse: lighthouseReport({ 'dom-size': { id: 'dom-size', score: 0, numericValue: 1500 } }),
    }))).toEqual([]);
  });
});
