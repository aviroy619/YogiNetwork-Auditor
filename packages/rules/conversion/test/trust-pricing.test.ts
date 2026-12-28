import { describe, expect, it } from 'vitest';
import {
  missingBusinessContactInfoRule,
  missingPricingInformationRule,
  missingTrustSignalsRule,
  type ConversionData,
  type ConversionPage,
} from '../src/index.js';
import { findingsFor, makeData, makePage } from './fixtures.js';

const withPage = (overrides: Partial<ConversionPage>, dataOverrides: Partial<ConversionData> = {}) =>
  makeData({ pages: [makePage(overrides)], ...dataOverrides });

describe('conversion.missing-business-contact-info', () => {
  it('reports when collected business contact data is empty', async () => {
    const findings = await findingsFor(missingBusinessContactInfoRule, makeData({
      businessContact: { phones: [], emails: [], address: null },
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('passes with any contact information', async () => {
    expect(await findingsFor(missingBusinessContactInfoRule, makeData())).toEqual([]);
    expect(await findingsFor(missingBusinessContactInfoRule, makeData({
      businessContact: { phones: [], emails: [], address: '1 Example Road' },
    }))).toEqual([]);
  });

  it('does not report when business contact data was not collected', async () => {
    const findings = await findingsFor(missingBusinessContactInfoRule, makeData({ businessContact: undefined }));
    expect(findings).toEqual([]);
  });
});

describe('conversion.missing-trust-signals', () => {
  it('warns when all collected trust signals are absent', async () => {
    const findings = await findingsFor(missingTrustSignalsRule, withPage({
      trustSignals: { reviews: false, testimonials: false, guarantees: false },
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('low');
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('is a low-confidence warning when trust signals were collected as empty', async () => {
    const findings = await findingsFor(missingTrustSignalsRule, withPage({ trustSignals: null }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.confidence).toBe('low');
  });

  it('passes when a trust signal is present', async () => {
    expect(await findingsFor(missingTrustSignalsRule, withPage({ trustSignals: { reviews: true } }))).toEqual([]);
  });

  it('does not assume trust requirements outside commercial pages or unknown states', async () => {
    expect(await findingsFor(missingTrustSignalsRule, withPage({
      pageType: 'content',
      trustSignals: { reviews: false },
    }))).toEqual([]);
    expect(await findingsFor(missingTrustSignalsRule, withPage({ trustSignals: { reviews: null } }))).toEqual([]);
    expect(await findingsFor(missingTrustSignalsRule, withPage({ trustSignals: undefined }))).toEqual([]);
  });
});

describe('conversion.missing-pricing-information', () => {
  it('reports a pricing page without prices', async () => {
    const findings = await findingsFor(missingPricingInformationRule, withPage({
      pageType: 'pricing',
      pricing: { hasPrices: false, priceCount: 0 },
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('infers absence from a zero price count', async () => {
    const findings = await findingsFor(missingPricingInformationRule, withPage({
      pageType: 'pricing',
      pricing: { priceCount: 0 },
    }));
    expect(findings).toHaveLength(1);
  });

  it('passes pages that show prices', async () => {
    expect(await findingsFor(missingPricingInformationRule, withPage({
      pageType: 'pricing',
      pricing: { hasPrices: true, priceCount: 5 },
    }))).toEqual([]);
    expect(await findingsFor(missingPricingInformationRule, withPage({
      pageType: 'pricing',
      pricing: { priceCount: 5 },
    }))).toEqual([]);
  });

  it('does not assume a pricing page or report uncollected pricing', async () => {
    expect(await findingsFor(missingPricingInformationRule, withPage({ pricing: { hasPrices: false } }))).toEqual([]);
    expect(await findingsFor(missingPricingInformationRule, withPage({
      pageType: 'pricing',
      pricing: undefined,
    }))).toEqual([]);
    expect(await findingsFor(missingPricingInformationRule, withPage({
      pageType: 'pricing',
      pricing: { hasPrices: null, priceCount: null },
    }))).toEqual([]);
  });
});
