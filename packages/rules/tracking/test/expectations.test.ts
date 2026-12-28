import { describe, expect, it } from 'vitest';
import {
  createMissingAdvertisingTagsRule,
  missingEcommerceTrackingRule,
  missingFormConversionRule,
  missingPurchaseEventRule,
  resolveTrackingConfig,
} from '../src/index.js';
import { findingsFor, makeData, makePage, tag } from './fixtures.js';

const config = resolveTrackingConfig();
const missingAdvertising = createMissingAdvertisingTagsRule(config);

describe('tracking.missing-advertising-conversion-tags', () => {
  it('reports absence only when the site declares the expectation', async () => {
    const data = makeData({ expectations: { advertisingConversionExpected: true } });
    const findings = await findingsFor(missingAdvertising, data);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.metadata?.trackingState).toBe('unverified');
    expect(findings[0]?.recommendation).toContain('not required for every website');
    expect(findings[0]?.recommendation).toContain('not proof');
  });

  it('passes when an advertising tag is detected', async () => {
    const data = makeData({
      expectations: { advertisingConversionExpected: true },
      pages: [makePage({ tags: [tag({ provider: 'meta-pixel', identifier: '123456789012345' })] })],
    });
    expect(await findingsFor(missingAdvertising, data)).toEqual([]);
  });

  it('does not assume advertising is expected', async () => {
    expect(await findingsFor(missingAdvertising, makeData())).toEqual([]);
    expect(await findingsFor(missingAdvertising, makeData({
      expectations: { advertisingConversionExpected: false },
    }))).toEqual([]);
  });
});

describe('expected event coverage', () => {
  it('reports missing ecommerce events when expected', async () => {
    const data = makeData({ expectations: { ecommerceExpected: true } });
    const findings = await findingsFor(missingEcommerceTrackingRule, data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metadata?.trackingState).toBe('unverified');
    expect(findings[0]?.recommendation).toContain('not proof');
  });

  it('passes when ecommerce events were observed', async () => {
    const data = makeData({
      expectations: { ecommerceExpected: true },
      pages: [makePage({
        requests: [{
          provider: 'ga4',
          url: 'https://www.google-analytics.com/g/collect',
          events: ['purchase', 'add_to_cart'],
        }],
      })],
    });
    expect(await findingsFor(missingEcommerceTrackingRule, data)).toEqual([]);
  });

  it('reports missing purchase events when expected', async () => {
    const findings = await findingsFor(missingPurchaseEventRule, makeData({
      expectations: { purchaseExpected: true },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metadata?.trackingState).toBe('unverified');

    const observed = await findingsFor(missingPurchaseEventRule, makeData({
      expectations: { purchaseExpected: true },
      pages: [makePage({ conversionEvents: [{ name: 'purchase', count: 1 }] })],
    }));
    expect(observed).toEqual([]);
  });

  it('reports missing form conversion events when expected', async () => {
    const findings = await findingsFor(missingFormConversionRule, makeData({
      expectations: { formConversionExpected: true },
    }));
    expect(findings).toHaveLength(1);

    const observed = await findingsFor(missingFormConversionRule, makeData({
      expectations: { formConversionExpected: true },
      pages: [makePage({ requests: [{ provider: 'ga4', url: 'x', events: ['generate_lead'] }] })],
    }));
    expect(observed).toEqual([]);
  });

  it('does nothing without expectations or event evidence', async () => {
    for (const rule of [
      missingEcommerceTrackingRule,
      missingPurchaseEventRule,
      missingFormConversionRule,
    ]) {
      expect(await findingsFor(rule, makeData())).toEqual([]);
    }
  });
});
