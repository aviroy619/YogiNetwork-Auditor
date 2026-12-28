import { describe, expect, it } from 'vitest';
import { createTechnicalSeoEngine } from '@yoginetwork/rules-technical-seo';
import { createConversionEngine } from '@yoginetwork/rules-conversion';
import { collectHtmlEvidence } from '../src/index.js';
import { acmeReport } from './site.js';

const dataset = collectHtmlEvidence(acmeReport());
const page = (url: string) => dataset.pages.find((candidate) => candidate.url === url)!;

describe('analytics and tracking evidence', () => {
  it('detects installed tags without claiming they fire', () => {
    const home = page('https://acme.test/');
    const ga4 = home.tracking.tags?.filter((tag) => tag.provider === 'ga4') ?? [];
    expect(ga4.length).toBeGreaterThan(0);
    expect(ga4.every((tag) => tag.state === 'installed')).toBe(true);
    expect(ga4.some((tag) => tag.identifier === 'G-TEST1234')).toBe(true);
    expect(home.tracking.tags?.some((tag) => tag.state === 'firing')).toBe(false);
    expect(home.tracking.requests).toBeUndefined();
    expect(home.tracking.consent).toBeUndefined();
    expect(home.tracking.pageviewCount).toBeUndefined();
    expect(home.details.analytics.note).toContain('never as loaded or firing');
    expect(home.details.analytics.scripts.some((script) => script.provider === 'ga4')).toBe(true);
    expect(home.details.analytics.inlineSamples.join(' ')).toContain("gtag('config'");
  });

  it('leaves non-tracker script tags unattributed', () => {
    const home = page('https://acme.test/');
    const appScript = home.details.analytics.scripts.find((script) => script.scriptUrl === '/app.js');
    expect(appScript?.provider).toBeNull();
    expect(appScript?.defer).toBe(true);
  });
});

describe('HTTP performance evidence', () => {
  it('passes crawler HTTP timings through without browser metrics', () => {
    const home = page('https://acme.test/');
    expect(home.performance.context?.source).toBe('http');
    expect(home.performance.server).toEqual({
      url: 'https://acme.test/',
      ttfbMs: 120,
      statusCode: 200,
    });
    expect(home.performance.metrics).toBeUndefined();
    expect(home.performance.field).toBeUndefined();
    expect(home.performance.lighthouse).toBeUndefined();
    expect(home.details.performance.contentEncoding).toBe('gzip');
    expect(home.details.performance.cacheControl).toBe('max-age=600');
  });

  it('marks browser-dependent checks as unverified', () => {
    const ids = dataset.unverified.map((check) => check.id);
    expect(ids).toEqual(expect.arrayContaining([
      'browser.visibility',
      'browser.analytics-firing',
      'browser.consent',
      'lighthouse.metrics',
      'field.inp',
    ]));
    expect(dataset.unverified.find((check) => check.id === 'browser.analytics-firing')?.requiredSource).toBe('browser');
  });
});

describe('audit rule integration', () => {
  it('exposes the exact data keys the existing rules read', () => {
    expect(Object.keys(dataset.auditData).sort()).toEqual([
      'conversion',
      'localSeo',
      'performance',
      'schema',
      'technicalSeo',
      'tracking',
    ]);
  });

  it('produces technical SEO findings from the normalized evidence', async () => {
    const engine = createTechnicalSeoEngine();
    const audit = await engine.run({ target: { url: 'https://acme.test/' }, data: dataset.auditData });
    expect(audit.summary.rulesErrored).toBe(0);
    const ids = audit.findings.map((finding) => finding.ruleId);
    expect(ids).toContain('technical-seo.duplicate-titles');
    expect(ids).toContain('technical-seo.missing-canonical');
    expect(ids).toContain('technical-seo.missing-image-alt');
  });

  it('produces conversion findings from static form evidence', async () => {
    const engine = createConversionEngine();
    const audit = await engine.run({ target: { url: 'https://acme.test/contact' }, data: dataset.auditData });
    expect(audit.summary.rulesErrored).toBe(0);
    const ids = audit.findings.map((finding) => finding.ruleId);
    expect(ids).toContain('conversion.missing-form-field-label');
  });
});
