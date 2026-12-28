import { describe, expect, it } from 'vitest';
import { accessibilityRules, createAccessibilityEngine } from '../src/index.js';
import { axeResult, axeResults, makeData, makePage } from './fixtures.js';

describe('accessibility rules integration', () => {
  it('registers the 25 accessibility rules with unique ids', () => {
    expect(accessibilityRules).toHaveLength(25);
    const ids = accessibilityRules.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(25);
    expect(ids.every((id) => id.startsWith('accessibility.'))).toBe(true);
    expect(accessibilityRules.every((rule) => rule.category === 'accessibility')).toBe(true);
  });

  it('passes a healthy page without findings', async () => {
    const report = await createAccessibilityEngine().run({
      target: { url: 'https://acme.example/' },
      data: { accessibility: makeData() },
    });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesExecuted).toBe(25);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('returns no findings when no accessibility data was collected', async () => {
    const report = await createAccessibilityEngine().run({ target: { url: 'https://acme.example/' } });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('reports violations, manual-review and unverified states together', async () => {
    const page = makePage({
      axe: axeResults({
        violations: [
          axeResult({ id: 'button-name', impact: 'critical', nodes: [{ target: ['button.icon'], html: '<button></button>' }] }),
          axeResult({ id: 'image-alt', impact: 'serious', nodes: [{ target: ['img.logo'], html: '<img src="logo.png">' }] }),
        ],
        incomplete: [
          axeResult({ id: 'color-contrast', impact: 'serious', nodes: [{ target: ['#hero'] }] }),
        ],
      }),
      keyboard: [
        { kind: 'focus', selector: 'div.card', role: 'button', reachableByTab: false },
        { kind: 'trap', selector: '#modal', trapped: true },
      ],
      media: [{ kind: 'audio', autoplay: true, hasControls: false }],
      zoom: { zoomPercent: 200 },
      flashing: { flashesPerSecond: 4, selector: '#banner' },
    });

    const report = await createAccessibilityEngine().run({
      target: { url: page.url },
      data: { accessibility: makeData({ pages: [page] }) },
    });

    const ruleIds = report.findings.map((finding) => finding.ruleId);
    expect(ruleIds).toEqual(expect.arrayContaining([
      'accessibility.button-without-accessible-name',
      'accessibility.missing-image-alternatives',
      'accessibility.insufficient-contrast',
      'accessibility.keyboard-inaccessible',
      'accessibility.keyboard-trap',
      'accessibility.autoplay-audio-without-controls',
      'accessibility.zoom-reflow',
      'accessibility.flashing-content',
    ]));

    const states = report.findings.map((finding) => finding.metadata?.accessibilityState);
    expect(states).toContain('confirmed');
    expect(states).toContain('manual-review');
    expect(states).toContain('unverified');
    expect(report.findings.some((finding) => finding.classification === 'confirmed')).toBe(true);
    expect(report.findings.some((finding) => finding.classification === 'heuristic')).toBe(true);

    const contrast = report.findings.find((finding) => finding.ruleId === 'accessibility.insufficient-contrast');
    expect(contrast?.metadata?.axeRuleId).toBe('color-contrast');
    expect(contrast?.evidence.some((item) => item.value === '#hero')).toBe(true);
    expect(contrast?.recommendation).toContain('does not prove compliance');

    expect(report.summary.rulesErrored).toBe(0);
    expect(report.findings.every((finding) => finding.evidence.length > 0)).toBe(true);
    expect(report.findings.every((finding) => finding.recommendation !== undefined)).toBe(true);
    expect(ruleIds.every((ruleId) => ruleId.startsWith('accessibility.'))).toBe(true);
  });
});
