import { describe, expect, it } from 'vitest';
import {
  incompleteArticleRule,
  incompleteProductRule,
  invalidPriceRule,
  type SchemaEntity,
} from '../src/index.js';
import {
  articleEntity,
  findingsFor,
  makeData,
  makePage,
  offerEntity,
  productEntity,
} from './fixtures.js';

const pageWith = (entities: readonly SchemaEntity[] | undefined) =>
  makeData({ pages: [makePage({ entities })] });

describe('schema.incomplete-product', () => {
  it('reports a Product without offers', async () => {
    const findings = await findingsFor(incompleteProductRule, pageWith([
      productEntity({ properties: { name: 'Acme Widget', image: 'https://acme.example/widget.jpg' } }),
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain('offers');
  });

  it('reports an Offer without price or currency', async () => {
    const findings = await findingsFor(incompleteProductRule, pageWith([
      productEntity({
        properties: {
          name: 'Acme Widget',
          image: 'https://acme.example/widget.jpg',
          offers: [{ '@type': 'Offer', priceCurrency: 'USD' }],
        },
      }),
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain('offer.price');
  });

  it('passes complete products and uncollected entities', async () => {
    expect(await findingsFor(incompleteProductRule, pageWith([productEntity()]))).toEqual([]);
    expect(await findingsFor(incompleteProductRule, pageWith(undefined))).toEqual([]);
    expect(await findingsFor(incompleteProductRule, makeData())).toEqual([]);
  });
});

describe('schema.invalid-price', () => {
  it('reports negative prices and malformed currencies', async () => {
    const findings = await findingsFor(invalidPriceRule, pageWith([
      offerEntity({ properties: { price: -5, priceCurrency: 'EURO' } }),
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain('negative');
    expect(findings[0]?.description).toContain('ISO 4217');
  });

  it('reports non-numeric prices', async () => {
    const findings = await findingsFor(invalidPriceRule, pageWith([
      offerEntity({ properties: { price: 'free', priceCurrency: 'USD' } }),
    ]));
    expect(findings).toHaveLength(1);
  });

  it('passes valid offers and uncollected data', async () => {
    expect(await findingsFor(invalidPriceRule, pageWith([offerEntity()]))).toEqual([]);
    expect(await findingsFor(invalidPriceRule, pageWith(undefined))).toEqual([]);
  });
});

describe('schema.incomplete-article', () => {
  it('reports missing author, image and datePublished', async () => {
    const findings = await findingsFor(incompleteArticleRule, pageWith([
      articleEntity({ properties: { headline: 'How to fix a leaking tap' } }),
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain('author');
    expect(findings[0]?.description).toContain('image');
    expect(findings[0]?.description).toContain('datePublished');
  });

  it('passes complete articles and uncollected entities', async () => {
    expect(await findingsFor(incompleteArticleRule, pageWith([articleEntity()]))).toEqual([]);
    expect(await findingsFor(incompleteArticleRule, pageWith(undefined))).toEqual([]);
  });
});
