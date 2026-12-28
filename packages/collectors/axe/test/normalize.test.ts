import { describe, expect, it } from 'vitest';
import { AXE_DISCLAIMER, normalizeAxeResults } from '../src/index.js';

const RAW = {
  url: 'https://example.test/contact',
  timestamp: '2026-01-01T00:00:00.000Z',
  testEngine: { name: 'axe-core', version: '4.10.0' },
  violations: [
    {
      id: 'color-contrast',
      impact: 'serious',
      description: 'Elements must meet minimum color contrast ratio thresholds',
      help: 'Elements must have sufficient color contrast',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.10/color-contrast',
      tags: ['cat.color', 'wcag2aa', 'wcag143'],
      nodes: [
        {
          target: ['#cta'],
          html: '<button id="cta">Book</button>',
          impact: 'serious',
          failureSummary: 'Fix any of the following: Element has insufficient color contrast',
          any: [{ id: 'color-contrast', message: 'Element has insufficient color contrast', data: { ratio: 2.1 } }],
          all: [],
          none: [],
        },
        { target: ['#a'], impact: 'minor' },
        { target: ['#b'], impact: 'minor' },
      ],
    },
    { id: 'label', impact: 'critical', tags: ['wcag2a', 'wcag412'], nodes: [{ target: [['#frame', '#input']] }] },
  ],
  passes: [{ id: 'html-has-lang', impact: null, tags: ['wcag2a'], nodes: [{ target: ['html'] }] }],
  incomplete: [{ id: 'link-in-text-block', impact: 'serious', tags: ['wcag2a'], nodes: [{ target: ['p a'] }] }],
  inapplicable: [{ id: 'video-caption', tags: ['wcag2a'], nodes: [] }],
};

describe('normalizeAxeResults', () => {
  it('preserves rule ids, impact, WCAG tags, selectors and failure summaries', () => {
    const out = normalizeAxeResults(RAW);
    expect(out.status).toBe('completed');
    const contrast = out.results?.violations?.[0];
    expect(contrast).toMatchObject({ id: 'color-contrast', impact: 'serious', tags: ['cat.color', 'wcag2aa', 'wcag143'] });
    expect(contrast?.nodes?.[0]).toMatchObject({
      target: ['#cta'],
      html: '<button id="cta">Book</button>',
      failureSummary: 'Fix any of the following: Element has insufficient color contrast',
      impact: 'serious',
    });
    expect(contrast?.nodes?.[0]?.any?.[0]).toMatchObject({ id: 'color-contrast', data: { ratio: 2.1 } });
  });

  it('keeps passes, incomplete and inapplicable buckets separate from violations', () => {
    const out = normalizeAxeResults(RAW);
    expect(out.results?.passes?.map((result) => result.id)).toEqual(['html-has-lang']);
    expect(out.results?.incomplete?.map((result) => result.id)).toEqual(['link-in-text-block']);
    expect(out.results?.inapplicable?.map((result) => result.id)).toEqual(['video-caption']);
    expect(out.counts).toMatchObject({ violations: 2, passes: 1, incomplete: 1, inapplicable: 1 });
  });

  it('flattens frame targets and reports the engine version', () => {
    const out = normalizeAxeResults(RAW);
    expect(out.results?.violations?.[1]?.nodes?.[0]?.target).toEqual(['#frame ↳ #input']);
    expect(out.results?.testEngine).toEqual({ name: 'axe-core', version: '4.10.0' });
  });

  it('collects unique WCAG tags from violations only', () => {
    const out = normalizeAxeResults(RAW);
    expect(out.violationWcagTags).toEqual(['wcag143', 'wcag2a', 'wcag2aa', 'wcag412']);
  });

  it('caps results and nodes and reports the truncation', () => {
    const out = normalizeAxeResults(RAW, { maxNodesPerResult: 1, maxResultsPerBucket: 1 });
    expect(out.results?.violations).toHaveLength(1);
    expect(out.results?.violations?.[0]?.nodes).toHaveLength(1);
    expect(out.counts.truncatedNodes).toBe(2);
    expect(out.counts.truncatedResults).toBe(1);
  });

  it('omits html when disabled rather than inventing an empty snippet', () => {
    const out = normalizeAxeResults(RAW, { includeHtml: false });
    const node = out.results?.violations?.[0]?.nodes?.[0];
    expect(node).not.toHaveProperty('html');
  });

  it('always attaches the WCAG-subset disclaimer', () => {
    const out = normalizeAxeResults({ violations: [], passes: [], incomplete: [], inapplicable: [] });
    expect(out.disclaimer).toBe(AXE_DISCLAIMER);
    expect(out.disclaimer).toContain('do not establish WCAG conformance');
    expect(out.counts.violations).toBe(0);
  });

  it('rejects payloads that are not objects', () => {
    expect(() => normalizeAxeResults('nope')).toThrow('unexpected payload');
    expect(() => normalizeAxeResults(null)).toThrow('unexpected payload');
  });
});
