import { describe, expect, it } from 'vitest';
import type { AuditRule } from '@yoginetwork/contracts';
import {
  incompleteLocalBusinessSchemaRule,
  missingLocalBusinessSchemaRule,
  structuredDataMismatchRule,
  type LocalSeoPage,
} from '../src/index.js';
import { ADDRESS, findingsFor, localBusinessJsonLd, makeData, makePage } from './fixtures.js';

const evaluate = (rule: AuditRule, pages: readonly LocalSeoPage[]) =>
  findingsFor(rule, makeData({ pages }));

const pageWith = (overrides = {}) => [makePage(overrides)];

describe('local-seo.missing-localbusiness-schema', () => {
  it('reports collected JSON-LD without a LocalBusiness node', async () => {
    const findings = await evaluate(missingLocalBusinessSchemaRule, pageWith({ jsonLd: [] }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('passes when a LocalBusiness node exists', async () => {
    expect(await evaluate(missingLocalBusinessSchemaRule, pageWith())).toEqual([]);
  });

  it('does not report when JSON-LD was not collected', async () => {
    expect(await evaluate(missingLocalBusinessSchemaRule, pageWith({ jsonLd: undefined }))).toEqual([]);
  });
});

describe('local-seo.incomplete-localbusiness-schema', () => {
  it('reports missing telephone and address', async () => {
    const findings = await evaluate(incompleteLocalBusinessSchemaRule, pageWith({
      jsonLd: localBusinessJsonLd({ telephone: undefined, address: undefined }),
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.evidence?.some((item) => item.value?.includes('telephone'))).toBe(true);
    expect(findings[0]?.evidence?.some((item) => item.value?.includes('address'))).toBe(true);
  });

  it('reports a missing postal code in a nested address', async () => {
    const findings = await evaluate(incompleteLocalBusinessSchemaRule, pageWith({
      jsonLd: localBusinessJsonLd({ address: { '@type': 'PostalAddress', ...ADDRESS, postalCode: undefined } }),
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence?.some((item) => item.value?.includes('address.postalCode'))).toBe(true);
  });

  it('passes complete structured data and skips uncollected pages', async () => {
    expect(await evaluate(incompleteLocalBusinessSchemaRule, pageWith())).toEqual([]);
    expect(await evaluate(incompleteLocalBusinessSchemaRule, pageWith({ jsonLd: undefined }))).toEqual([]);
  });
});

describe('local-seo.structured-data-mismatch', () => {
  it('reports a different name with medium confidence', async () => {
    const findings = await evaluate(structuredDataMismatchRule, pageWith({
      jsonLd: localBusinessJsonLd({ name: 'Acme Drains' }),
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.confidence).toBe('medium');
    expect(findings[0]?.evidence?.some((item) => item.value === 'Acme Drains')).toBe(true);
  });

  it('reports a different phone with high confidence', async () => {
    const findings = await evaluate(structuredDataMismatchRule, pageWith({
      phones: ['+1 415 555 0199'],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.confidence).toBe('high');
    expect(findings[0]?.title).toMatch(/phone/i);
  });

  it('reports a different address with high severity', async () => {
    const findings = await evaluate(structuredDataMismatchRule, pageWith({
      address: { ...ADDRESS, streetAddress: '999 Other Road' },
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[0]?.title).toMatch(/address/i);
  });

  it('does not flag legal suffix differences', async () => {
    expect(await evaluate(structuredDataMismatchRule, pageWith({ businessName: 'Acme Plumbing, Inc.' }))).toEqual([]);
  });

  it('does not compare fields that were not collected', async () => {
    const findings = await evaluate(structuredDataMismatchRule, pageWith({
      businessName: undefined,
      phones: undefined,
      address: undefined,
    }));
    expect(findings).toEqual([]);
  });
});
