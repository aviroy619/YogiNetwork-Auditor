import { describe, expect, it } from 'vitest';
import {
  createUnusedCssRule,
  createUnusedJavaScriptRule,
  renderBlockingRule,
  resolvePerformanceConfig,
} from '../src/index.js';
import { findingsFor, lighthouseReport, pageOnly } from './fixtures.js';

const config = resolvePerformanceConfig();

describe('performance.render-blocking-resources', () => {
  it('reports render-blocking items from Lighthouse', async () => {
    const findings = await findingsFor(renderBlockingRule, pageOnly({
      lighthouse: lighthouseReport({
        'render-blocking-resources': {
          id: 'render-blocking-resources',
          score: 0,
          details: { items: [{ url: 'https://acme.example/theme.css', wastedMs: 320 }] },
        },
      }),
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.evidence.some((item) => item.value === 'lighthouse')).toBe(true);
    expect(findings[0]?.evidence.some((item) => item.value === 'mobile')).toBe(true);
  });

  it('passes without items or report', async () => {
    expect(await findingsFor(renderBlockingRule, pageOnly())).toEqual([]);
    expect(await findingsFor(renderBlockingRule, pageOnly({
      lighthouse: lighthouseReport({ 'render-blocking-resources': { id: 'x', score: 1, details: { items: [] } } }),
    }))).toEqual([]);
    expect(await findingsFor(renderBlockingRule, pageOnly({ lighthouse: undefined }))).toEqual([]);
  });
});

describe('unused JavaScript and CSS', () => {
  it('reports unused JS above the byte threshold', async () => {
    const findings = await findingsFor(createUnusedJavaScriptRule(config), pageOnly({
      lighthouse: lighthouseReport({
        'unused-javascript': {
          id: 'unused-javascript',
          score: 0,
          details: { items: [{ url: 'https://acme.example/app.js', wastedBytes: 60_000 }] },
        },
      }),
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('ignores unused bytes below the threshold', async () => {
    const findings = await findingsFor(createUnusedCssRule(config), pageOnly({
      lighthouse: lighthouseReport({
        'unused-css-rules': {
          id: 'unused-css-rules',
          score: 0,
          details: { items: [{ url: 'https://acme.example/theme.css', wastedBytes: 500 }] },
        },
      }),
    }));
    expect(findings).toEqual([]);
  });

  it('reports unused CSS and skips without Lighthouse data', async () => {
    const findings = await findingsFor(createUnusedCssRule(config), pageOnly({
      lighthouse: lighthouseReport({
        'unused-css-rules': {
          id: 'unused-css-rules',
          score: 0,
          details: { items: [{ url: 'https://acme.example/theme.css', wastedBytes: 30_000 }] },
        },
      }),
    }));
    expect(findings).toHaveLength(1);
    expect(await findingsFor(createUnusedCssRule(config), pageOnly({ lighthouse: undefined }))).toEqual([]);
  });
});
