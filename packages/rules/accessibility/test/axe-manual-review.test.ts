import { describe, expect, it } from 'vitest';
import {
  insufficientContrastRule,
  invalidHeadingStructureRule,
  missingImageAlternativesRule,
} from '../src/index.js';
import { axeResult, axeResults, findingsFor, pageWithAxe } from './fixtures.js';

describe('axe incomplete results (manual review)', () => {
  it('never treats incomplete results as confirmed violations', async () => {
    const incomplete = axeResult({
      id: 'color-contrast',
      impact: 'serious',
      nodes: [
        { target: ['#hero-title'], html: '<h1>Hero</h1>' },
        { target: ['#hero-sub'], html: '<p>Sub</p>' },
      ],
    });
    const findings = await findingsFor(insufficientContrastRule, pageWithAxe(axeResults({ incomplete: [incomplete] })));

    expect(findings).toHaveLength(1);
    const finding = findings[0]!;
    expect(finding.classification).toBe('heuristic');
    expect(finding.confidence).toBe('medium');
    expect(finding.metadata?.accessibilityState).toBe('manual-review');
    expect(finding.metadata?.axeBucket).toBe('incomplete');
    expect(finding.description).toContain('not violations');
    expect(finding.description).toContain('2 element(s)');
    expect(finding.evidence.some((item) => item.value === 'incomplete')).toBe(true);
    expect(finding.evidence.some((item) => item.value === '#hero-title')).toBe(true);
  });

  it('keeps incomplete best-practice results as heuristic manual review', async () => {
    const incomplete = axeResult({ id: 'heading-order', tags: ['best-practice'], nodes: [{ target: ['h2'] }] });
    const findings = await findingsFor(invalidHeadingStructureRule, pageWithAxe(axeResults({ incomplete: [incomplete] })));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.metadata?.accessibilityState).toBe('manual-review');
  });

  it('reports both violations and manual-review items separately', async () => {
    const violation = axeResult({ id: 'image-alt', nodes: [{ target: ['img.a'] }] });
    const incomplete = axeResult({ id: 'image-alt', nodes: [{ target: ['img.b'] }] });
    const findings = await findingsFor(
      missingImageAlternativesRule,
      pageWithAxe(axeResults({ violations: [violation], incomplete: [incomplete] })),
    );

    expect(findings).toHaveLength(2);
    expect(findings.filter((finding) => finding.classification === 'confirmed')).toHaveLength(1);
    expect(findings.filter((finding) => finding.classification === 'heuristic')).toHaveLength(1);
  });

  it('ignores empty incomplete buckets and passes/inapplicable results', async () => {
    const passed = axeResult({ id: 'color-contrast', nodes: [] });
    const findings = await findingsFor(insufficientContrastRule, pageWithAxe(axeResults({
      incomplete: [{ ...axeResult({ id: 'color-contrast' }), nodes: [] }],
      passes: [passed],
      inapplicable: [passed],
    })));
    expect(findings).toEqual([]);
  });

  it('does not report when axe buckets were not collected', async () => {
    const findings = await findingsFor(insufficientContrastRule, pageWithAxe({
      violations: undefined,
      incomplete: undefined,
    }));
    expect(findings).toEqual([]);
  });
});
