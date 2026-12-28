import { describe, expect, it } from 'vitest';
import { createLocalSeoEngine, localSeoRules } from '../src/index.js';
import { makeData, makePage } from './fixtures.js';

const run = async (pages: ReturnType<typeof makePage>[]) =>
  createLocalSeoEngine().run({
    target: { url: 'https://acme.example/' },
    data: { localSeo: makeData({ pages }) },
  });

/** Page content a healthy local business page would show: locality in the title and heading, trust wording. */
const HEALTHY_CONTENT = {
  title: 'Plumbing in Springfield',
  h1s: ['Springfield plumbers'],
  visibleText: 'Rated 4.8 out of 5 by our customers. Read our testimonials.',
};

describe('local SEO rules integration', () => {
  it('registers exactly the 17 local SEO rules with unique ids', () => {
    expect(localSeoRules).toHaveLength(17);
    const ids = localSeoRules.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('passes a healthy single-page audit without findings', async () => {
    const report = await run([makePage(HEALTHY_CONTENT)]);

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesExecuted).toBe(17);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('runs all rules on a multi-page site without errors', async () => {
    const report = await run([
      makePage({ ...HEALTHY_CONTENT, url: 'https://acme.example/' }),
      makePage({ ...HEALTHY_CONTENT, url: 'https://acme.example/about', isPrimary: false }),
      makePage({ ...HEALTHY_CONTENT, url: 'https://acme.example/contact', isPrimary: false }),
    ]);

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('reports the expected set of confirmed issues for a bare page', async () => {
    const report = await run([
      makePage({
        businessName: null,
        address: null,
        phones: null,
        links: [],
        jsonLd: [],
        openingHours: null,
        hasContactForm: false,
      }),
    ]);

    const ruleIds = report.findings.map((finding) => finding.ruleId).sort();

    expect(ruleIds).toEqual([
      'local-seo.missing-business-address',
      'local-seo.missing-business-name',
      'local-seo.missing-business-phone',
      'local-seo.missing-contact-page',
      'local-seo.missing-localbusiness-schema',
      'local-seo.missing-opening-hours',
    ]);
    expect(report.summary.rulesErrored).toBe(0);
    expect(report.findings.every((finding) => finding.confidence !== undefined)).toBe(true);
    expect(report.findings.every((finding) => finding.evidence.length > 0)).toBe(true);
  });

  it('returns no findings when the platform collected no local SEO data', async () => {
    const report = await createLocalSeoEngine().run({ target: { url: 'https://acme.example/' } });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesErrored).toBe(0);
  });
});
