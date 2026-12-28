import { describe, expect, it } from 'vitest';
import { invalidDatesRule, invalidRatingsRule, type SchemaEntity } from '../src/index.js';
import { articleEntity, entity, findingsFor, makeData, makePage } from './fixtures.js';

const pageWith = (entities: readonly SchemaEntity[] | undefined) =>
  makeData({ pages: [makePage({ entities })] });

const ratingEntity = (properties: Record<string, unknown>) => entity({
  types: ['AggregateRating'],
  nested: true,
  properties,
});

describe('schema.invalid-date', () => {
  it('reports malformed dates', async () => {
    const findings = await findingsFor(invalidDatesRule, pageWith([
      articleEntity({
        properties: {
          headline: 'H',
          author: { '@type': 'Person', name: 'J' },
          image: 'https://acme.example/i.jpg',
          datePublished: '2026-13-45',
        },
      }),
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain('datePublished');
  });

  it('reports dateModified earlier than datePublished', async () => {
    const findings = await findingsFor(invalidDatesRule, pageWith([
      articleEntity({
        properties: { headline: 'H', datePublished: '2026-02-10', dateModified: '2026-01-01' },
      }),
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.title).toContain('earlier');
  });

  it('passes valid dates and uncollected data', async () => {
    expect(await findingsFor(invalidDatesRule, pageWith([articleEntity()]))).toEqual([]);
    expect(await findingsFor(invalidDatesRule, pageWith(undefined))).toEqual([]);
  });
});

describe('schema.invalid-rating', () => {
  it('reports rating values outside the 1-5 scale', async () => {
    const findings = await findingsFor(invalidRatingsRule, pageWith([
      ratingEntity({ ratingValue: 9, reviewCount: 12 }),
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain('1-5');
  });

  it('reports invalid review counts and best/worst rating order', async () => {
    const badCount = await findingsFor(invalidRatingsRule, pageWith([
      ratingEntity({ ratingValue: 4.5, reviewCount: -2 }),
    ]));
    expect(badCount).toHaveLength(1);

    const badRange = await findingsFor(invalidRatingsRule, pageWith([
      ratingEntity({ ratingValue: 4.5, reviewCount: 3, bestRating: 5, worstRating: 8 }),
    ]));
    expect(badRange).toHaveLength(1);
  });

  it('passes valid ratings and uncollected data', async () => {
    expect(await findingsFor(invalidRatingsRule, pageWith([
      ratingEntity({ ratingValue: 4.5, reviewCount: 12 }),
    ]))).toEqual([]);
    expect(await findingsFor(invalidRatingsRule, pageWith(undefined))).toEqual([]);
  });
});
