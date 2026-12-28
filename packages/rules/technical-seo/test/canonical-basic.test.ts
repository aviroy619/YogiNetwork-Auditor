import { describe, expect, it } from 'vitest';
import {
  indexableNonCanonicalRule,
  invalidCanonicalRule,
  missingCanonicalRule,
} from '../src/index.js';
import { findingsFor, pageOnly } from './fixtures.js';

describe('technical-seo.indexable-non-canonical', () => {
  it('reports an indexable URL that canonicalises elsewhere', async () => {
    const findings = await findingsFor(indexableNonCanonicalRule, pageOnly({
      canonical: 'https://acme.example/other',
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('does not report without a measured indexing decision', async () => {
    const findings = await findingsFor(indexableNonCanonicalRule, pageOnly({
      canonical: 'https://acme.example/other',
      robots: undefined,
    }));
    expect(findings).toEqual([]);
  });

  it('passes self-canonical pages', async () => {
    expect(await findingsFor(indexableNonCanonicalRule, pageOnly())).toEqual([]);
  });
});

describe('technical-seo.missing-canonical', () => {
  it('warns when an indexable page has no canonical', async () => {
    const findings = await findingsFor(missingCanonicalRule, pageOnly({ canonical: null }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('does not report non-indexable pages or uncollected canonical state', async () => {
    expect(await findingsFor(missingCanonicalRule, pageOnly({
      canonical: null,
      robots: { index: false, noindex: true },
    }))).toEqual([]);
    expect(await findingsFor(missingCanonicalRule, pageOnly({ canonical: undefined }))).toEqual([]);
  });
});

describe('technical-seo.invalid-canonical', () => {
  it('reports multiple canonical tags', async () => {
    const findings = await findingsFor(invalidCanonicalRule, pageOnly({ canonicalCount: 2 }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.value === '2')).toBe(true);
  });

  it('reports empty and relative canonical URLs', async () => {
    expect(await findingsFor(invalidCanonicalRule, pageOnly({ canonical: '' }))).toHaveLength(1);
    const relative = await findingsFor(invalidCanonicalRule, pageOnly({ canonical: '/home' }));
    expect(relative).toHaveLength(1);
    expect(relative[0]?.title).toMatch(/not absolute/);
  });

  it('passes absolute canonicals and uncollected canonical state', async () => {
    expect(await findingsFor(invalidCanonicalRule, pageOnly())).toEqual([]);
    expect(await findingsFor(invalidCanonicalRule, pageOnly({ canonical: undefined, canonicalCount: undefined }))).toEqual([]);
  });
});
