import { describe, expect, it } from 'vitest';
import { createTrackingEngine, trackingRules } from '../src/index.js';
import { makeData, makePage, tag } from './fixtures.js';

describe('tracking rules integration', () => {
  it('registers the 20 tracking rules with unique ids', () => {
    expect(trackingRules).toHaveLength(20);
    const ids = trackingRules.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(20);
    expect(ids.every((id) => id.startsWith('tracking.'))).toBe(true);
    expect(trackingRules.every((rule) => rule.category === 'analytics')).toBe(true);
  });

  it('passes a healthy page without findings', async () => {
    const report = await createTrackingEngine().run({
      target: { url: 'https://acme.example/' },
      data: { tracking: makeData() },
    });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesExecuted).toBe(20);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('returns no findings when no tracking data was collected', async () => {
    const report = await createTrackingEngine().run({ target: { url: 'https://acme.example/' } });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('reports installation, consent, event and expectation problems together', async () => {
    const page = makePage({
      tags: [
        tag(),
        tag({ selector: '#duplicate' }),
        tag({ provider: 'gtm', identifier: 'GTM-ABC123', selector: '#gtm' }),
        tag({ provider: 'meta-pixel', identifier: 'bad-pixel-id', state: 'failed', selector: '#fb' }),
      ],
      requests: [
        { provider: 'meta-pixel', url: 'https://www.facebook.com/tr?id=123456789012345', statusCode: 500, resourceType: 'image', consentGranted: true },
      ],
      consent: { detected: false, recorded: 'denied', requestsWhileDenied: 2 },
      payloadSamples: ['event=purchase&email=user@example.com'],
      pageviewCount: 2,
      conversionEvents: [{ name: 'purchase', count: 2 }],
    });

    const report = await createTrackingEngine().run({
      target: { url: page.url },
      data: {
        tracking: makeData({
          pages: [page],
          expectations: {
            advertisingConversionExpected: true,
            purchaseExpected: true,
            formConversionExpected: true,
            requiredPages: [{ url: page.url, providers: ['ga4', 'linkedin-insight'] }],
          },
        }),
      },
    });

    const ruleIds = report.findings.map((finding) => finding.ruleId);
    expect(ruleIds).toEqual(expect.arrayContaining([
      'tracking.duplicate-ga4',
      'tracking.invalid-identifier',
      'tracking.failed-script-request',
      'tracking.request-error',
      'tracking.duplicate-pageviews',
      'tracking.duplicate-conversion-events',
      'tracking.missing-consent-interface',
      'tracking.consent-inconsistency',
      'tracking.potential-pii',
      'tracking.missing-expected-tags',
      'tracking.missing-form-conversion-event',
    ]));

    const states = report.findings.map((finding) => finding.metadata?.trackingState);
    expect(states).toContain('confirmed');
    expect(states).toContain('observed');
    expect(states).toContain('unverified');
    expect(states).toContain('manual-review');
    expect(report.findings.some((finding) => finding.classification === 'confirmed')).toBe(true);
    expect(report.findings.some((finding) => finding.classification === 'heuristic')).toBe(true);

    const pii = report.findings.find((finding) => finding.ruleId === 'tracking.potential-pii');
    expect(JSON.stringify(pii?.evidence)).not.toContain('user@example.com');
    expect(JSON.stringify(pii?.evidence)).toContain('[redacted-email]');

    expect(report.summary.rulesErrored).toBe(0);
    expect(report.findings.every((finding) => finding.evidence.length > 0)).toBe(true);
    expect(report.findings.every((finding) => finding.recommendation !== undefined)).toBe(true);
    expect(ruleIds.every((ruleId) => ruleId.startsWith('tracking.'))).toBe(true);
  });
});
