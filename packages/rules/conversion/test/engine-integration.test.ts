import { describe, expect, it } from 'vitest';
import { conversionRules, createConversionEngine } from '../src/index.js';
import { makeData, makePage } from './fixtures.js';

describe('conversion rules integration', () => {
  it('registers the 20 conversion rules with unique ids', () => {
    expect(conversionRules).toHaveLength(20);
    const ids = conversionRules.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith('conversion.'))).toBe(true);
  });

  it('passes a healthy commercial page without findings', async () => {
    const report = await createConversionEngine().run({
      target: { url: 'https://acme.example/' },
      data: { conversion: makeData() },
    });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesExecuted).toBe(20);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('handles multi-page audits and desktop/mobile evidence', async () => {
    const report = await createConversionEngine().run({
      target: { url: 'https://acme.example/' },
      data: {
        conversion: makeData({
          pages: [
            makePage(),
            makePage({ url: 'https://acme.example/pricing', isPrimary: false, pageType: 'pricing' }),
          ],
        }),
      },
    });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('reports the expected confirmed issues for a collected-but-empty page', async () => {
    const emptyPage = makePage({
      ctas: [],
      links: [],
      clickableElements: [],
      contact: null,
      forms: [],
      viewports: [
        { name: 'desktop', width: 1280, height: 800 },
        { name: 'mobile', width: 390, height: 844 },
      ],
      popups: [],
      stickyElements: [],
      trustSignals: null,
      pricing: null,
    });

    const report = await createConversionEngine().run({
      target: { url: 'https://acme.example/' },
      data: { conversion: makeData({ pages: [emptyPage], businessContact: null, contactFormPageUrl: null }) },
    });

    expect(report.findings.map((finding) => finding.ruleId).sort()).toEqual([
      'conversion.missing-accessible-contact-method',
      'conversion.missing-business-contact-info',
      'conversion.missing-primary-cta',
      'conversion.missing-trust-signals',
    ]);
    expect(report.summary.rulesErrored).toBe(0);
    expect(report.findings.every((finding) => finding.evidence.length > 0)).toBe(true);
    expect(report.findings.every((finding) => finding.recommendation !== undefined)).toBe(true);
  });

  it('returns no findings when no conversion data was collected', async () => {
    const report = await createConversionEngine().run({ target: { url: 'https://acme.example/' } });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesErrored).toBe(0);
  });
});
