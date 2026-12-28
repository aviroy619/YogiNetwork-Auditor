import { describe, expect, it } from 'vitest';
import {
  missingBusinessAddressRule,
  missingBusinessNameRule,
  missingBusinessPhoneRule,
} from '../src/index.js';
import { findingsFor, makeData, makePage } from './fixtures.js';

const data = (pageOverrides = {}) => makeData({ pages: [makePage(pageOverrides)] });

describe('local-seo.missing-business-name', () => {
  it('reports a confirmed missing business name', async () => {
    const findings = await findingsFor(missingBusinessNameRule, data({ businessName: null }));

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      ruleId: 'local-seo.missing-business-name',
      severity: 'high',
      confidence: 'high',
      location: 'https://acme.example/',
    });
    expect(findings[0]?.recommendation).toMatch(/Manual fix only/);
    expect(findings[0]?.evidence.length).toBeGreaterThan(0);
  });

  it('ignores pages where the name was not collected', async () => {
    const findings = await findingsFor(missingBusinessNameRule, data({ businessName: undefined }));
    expect(findings).toEqual([]);
  });

  it('passes when the name is present', async () => {
    const findings = await findingsFor(missingBusinessNameRule, data());
    expect(findings).toEqual([]);
  });
});

describe('local-seo.missing-business-address', () => {
  it('reports a confirmed missing address', async () => {
    const findings = await findingsFor(missingBusinessAddressRule, data({ address: null }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
  });

  it('reports an empty structured address', async () => {
    const findings = await findingsFor(missingBusinessAddressRule, data({ address: {} }));
    expect(findings).toHaveLength(1);
  });

  it('ignores uncollected addresses and passes valid ones', async () => {
    expect(await findingsFor(missingBusinessAddressRule, data({ address: undefined }))).toEqual([]);
    expect(await findingsFor(missingBusinessAddressRule, data())).toEqual([]);
  });
});

describe('local-seo.missing-business-phone', () => {
  it('reports a confirmed missing phone number with high confidence', async () => {
    const findings = await findingsFor(missingBusinessPhoneRule, data({ phones: null }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.confidence).toBe('high');
  });

  it('reports unreadable phone numbers with medium confidence', async () => {
    const findings = await findingsFor(missingBusinessPhoneRule, data({ phones: ['call us'] }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.confidence).toBe('medium');
    expect(findings[0]?.evidence.some((item) => item.value?.includes('call us'))).toBe(true);
  });

  it('ignores uncollected phones and passes valid ones', async () => {
    expect(await findingsFor(missingBusinessPhoneRule, data({ phones: undefined }))).toEqual([]);
    expect(await findingsFor(missingBusinessPhoneRule, data())).toEqual([]);
  });
});
