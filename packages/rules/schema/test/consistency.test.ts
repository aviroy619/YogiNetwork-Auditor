import { describe, expect, it } from 'vitest';
import { structuredDataConsistencyRule } from '../src/index.js';
import type { SchemaPage } from '../src/index.js';
import { articleEntity, entity, findingsFor, makeData, makePage, productEntity } from './fixtures.js';

const pageWith = (entities: SchemaPage['entities'], visible: SchemaPage['visible']) =>
  makeData({ pages: [makePage({ entities, visible })] });

describe('schema.inconsistent-with-visible-content', () => {
  it('reports a Product name that differs from the visible name', async () => {
    const findings = await findingsFor(structuredDataConsistencyRule, pageWith(
      [productEntity()],
      { name: 'Different Widget' },
    ));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('reports visible price and currency mismatches with high severity for price', async () => {
    const findings = await findingsFor(structuredDataConsistencyRule, pageWith(
      [productEntity()],
      { name: 'Acme Widget', price: 24.99, currency: 'EUR' },
    ));

    const priceFinding = findings.find((finding) => finding.title.includes('price'));
    expect(priceFinding?.severity).toBe('high');
    expect(findings.some((finding) => finding.title.includes('currency'))).toBe(true);
  });

  it('passes matching Product content and Article headlines', async () => {
    expect(await findingsFor(structuredDataConsistencyRule, pageWith(
      [productEntity()],
      { name: 'Acme Widget', price: 19.99, currency: 'USD' },
    ))).toEqual([]);

    expect(await findingsFor(structuredDataConsistencyRule, pageWith(
      [articleEntity()],
      { headline: 'How to fix a leaking tap' },
    ))).toEqual([]);

    const mismatch = await findingsFor(structuredDataConsistencyRule, pageWith(
      [articleEntity()],
      { headline: 'A different headline' },
    ));
    expect(mismatch).toHaveLength(1);
  });

  it('does not duplicate Local SEO NAP checks', async () => {
    const findings = await findingsFor(structuredDataConsistencyRule, pageWith(
      [entity({ properties: { name: 'Acme Plumbing', url: 'https://acme.example/' } })],
      { name: 'Totally Different Business Name' },
    ));
    expect(findings).toEqual([]);
  });

  it('does not report when visible content was not collected', async () => {
    expect(await findingsFor(structuredDataConsistencyRule, pageWith([productEntity()], null))).toEqual([]);
    expect(await findingsFor(structuredDataConsistencyRule, makeData())).toEqual([]);
  });
});
