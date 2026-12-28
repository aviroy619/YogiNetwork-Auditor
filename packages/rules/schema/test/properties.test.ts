import { describe, expect, it } from 'vitest';
import {
  GOOGLE_RICH_RESULTS_PROFILE,
  createInvalidPropertyValueRule,
  createInvalidUrlRule,
  createMissingRecommendedPropertiesRule,
  createMissingRequiredPropertiesRule,
  type SchemaEntity,
  type SchemaPage,
} from '../src/index.js';
import { entity, findingsFor, makeData, makePage, websiteEntity } from './fixtures.js';

const invalidValue = createInvalidPropertyValueRule(GOOGLE_RICH_RESULTS_PROFILE);
const missingRequired = createMissingRequiredPropertiesRule(GOOGLE_RICH_RESULTS_PROFILE);
const missingRecommended = createMissingRecommendedPropertiesRule(GOOGLE_RICH_RESULTS_PROFILE);
const invalidUrl = createInvalidUrlRule(GOOGLE_RICH_RESULTS_PROFILE);

const pageWith = (entities: readonly SchemaEntity[] | undefined, overrides: Partial<SchemaPage> = {}) =>
  makeData({ pages: [makePage({ entities, ...overrides })] });

describe('schema.invalid-property-value', () => {
  it('reports values that do not match the profile kinds', async () => {
    const findings = await findingsFor(invalidValue, pageWith([
      websiteEntity({ properties: { name: 123, url: 'https://acme.example/' } }),
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.value === 'string')).toBe(true);
  });

  it('passes valid values, unsupported types and uncollected entities', async () => {
    expect(await findingsFor(invalidValue, makeData())).toEqual([]);
    expect(await findingsFor(invalidValue, pageWith([websiteEntity({ types: ['Spaceship'], properties: { name: 1 } })]))).toEqual([]);
    expect(await findingsFor(invalidValue, pageWith(undefined))).toEqual([]);
  });
});

describe('schema.missing-required-property', () => {
  it('reports required properties for supported types', async () => {
    const findings = await findingsFor(missingRequired, pageWith([
      websiteEntity({ properties: { name: 'Acme' } }),
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain('url');
    expect(findings[0]?.description).toContain('rich result');
  });

  it('passes complete entities and skips uncollected data', async () => {
    expect(await findingsFor(missingRequired, makeData())).toEqual([]);
    expect(await findingsFor(missingRequired, pageWith(undefined))).toEqual([]);
    expect(await findingsFor(missingRequired, pageWith([entity({ types: ['Thing'] })]))).toEqual([]);
  });
});

describe('schema.missing-recommended-property', () => {
  it('warns heuristically about optional properties without ranking claims', async () => {
    const findings = await findingsFor(missingRecommended, pageWith([
      entity({
        properties: {
          name: 'Acme Plumbing',
          url: 'https://acme.example/',
          logo: 'https://acme.example/logo.png',
          sameAs: ['https://www.linkedin.com/company/acme'],
        },
      }),
    ]));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.recommendation).toMatch(/not treated as a ranking requirement/);
  });

  it('passes entities with all optional properties and types without recommendations', async () => {
    expect(await findingsFor(missingRecommended, makeData())).toEqual([]);
    expect(await findingsFor(missingRecommended, pageWith([websiteEntity()]))).toEqual([]);
  });
});

describe('schema.invalid-url', () => {
  it('reports invalid url properties and relative @id values', async () => {
    const findings = await findingsFor(invalidUrl, pageWith([
      websiteEntity({ properties: { name: 'Acme', url: 'not-a-url' } }),
      entity({ id: 'org-1', properties: { name: 'Acme', url: 'https://acme.example/' } }),
    ]));

    expect(findings).toHaveLength(2);
    expect(findings.some((finding) => finding.title.includes('@id'))).toBe(true);
  });

  it('passes absolute URLs, fragments and uncollected entities', async () => {
    expect(await findingsFor(invalidUrl, pageWith([
      entity({ id: '#org', properties: { name: 'Acme Plumbing', url: 'https://acme.example/' } }),
    ]))).toEqual([]);
    expect(await findingsFor(invalidUrl, pageWith(undefined))).toEqual([]);
    expect(await findingsFor(invalidUrl, makeData())).toEqual([]);
  });
});
