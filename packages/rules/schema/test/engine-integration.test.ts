import { describe, expect, it } from 'vitest';
import { createSchemaEngine, schemaRules } from '../src/index.js';
import {
  articleEntity,
  entity,
  makeData,
  makePage,
  offerEntity,
  productEntity,
  websiteEntity,
} from './fixtures.js';

describe('structured data rules integration', () => {
  it('registers the 20 schema rules with unique ids', () => {
    expect(schemaRules).toHaveLength(20);
    const ids = schemaRules.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(20);
    expect(ids.every((id) => id.startsWith('schema.'))).toBe(true);
  });

  it('passes a healthy page without findings', async () => {
    const report = await createSchemaEngine().run({
      target: { url: 'https://acme.example/' },
      data: { schema: makeData() },
    });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesExecuted).toBe(20);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('returns no findings when no schema data was collected', async () => {
    const report = await createSchemaEngine().run({ target: { url: 'https://acme.example/' } });

    expect(report.findings).toEqual([]);
    expect(report.summary.rulesErrored).toBe(0);
  });

  it('reports a mix of confirmed issues and heuristic warnings', async () => {
    const brokenPage = makePage({
      pageType: 'home',
      hasBreadcrumbNavigation: true,
      syntaxErrors: [{ format: 'json-ld', message: 'Unexpected token }' }],
      entities: [
        websiteEntity({ context: null, properties: { name: 123, url: 'not-a-url' } }),
        entity({ types: ['Spaceship'], properties: { name: 'Ship' } }),
        productEntity({
          properties: { name: 'Acme Widget', image: 'https://acme.example/widget.jpg' },
        }),
        offerEntity({ properties: { price: -1, priceCurrency: 'EURO' } }),
        articleEntity({
          properties: {
            headline: 'H',
            author: { '@type': 'Person', name: 'J' },
            image: 'https://acme.example/i.jpg',
            datePublished: 'not-a-date',
          },
        }),
        entity({
          types: ['AggregateRating'],
          nested: true,
          properties: { ratingValue: 9, reviewCount: 2 },
        }),
      ],
    });

    const report = await createSchemaEngine().run({
      target: { url: 'https://acme.example/' },
      data: {
        schema: makeData({
          site: { organizationExpected: true, breadcrumbsExpected: true },
          pages: [brokenPage],
        }),
      },
    });

    const ruleIds = report.findings.map((finding) => finding.ruleId);
    expect(ruleIds).toEqual(expect.arrayContaining([
      'schema.invalid-syntax',
      'schema.missing-context',
      'schema.unrecognized-type',
      'schema.invalid-property-value',
      'schema.invalid-url',
      'schema.missing-recommended-property',
      'schema.incomplete-product',
      'schema.invalid-price',
      'schema.invalid-date',
      'schema.invalid-rating',
      'schema.missing-organization',
      'schema.missing-breadcrumb',
    ]));
    expect(report.findings.some((finding) => finding.classification === 'confirmed')).toBe(true);
    expect(report.findings.some((finding) => finding.classification === 'heuristic')).toBe(true);
    expect(report.summary.rulesErrored).toBe(0);
    expect(report.findings.every((finding) => finding.evidence.length > 0)).toBe(true);
    expect(report.findings.every((finding) => finding.recommendation !== undefined)).toBe(true);
    expect(ruleIds.every((ruleId) => ruleId.startsWith('schema.'))).toBe(true);
  });
});
