import { describe, expect, it } from 'vitest';
import {
  createLongMetaDescriptionRule,
  createShortMetaDescriptionRule,
  duplicateMetaDescriptionsRule,
  missingMetaDescriptionRule,
  resolveTechnicalSeoConfig,
} from '../src/index.js';
import { findingsFor, makeData, makePage, pageOnly } from './fixtures.js';

const config = resolveTechnicalSeoConfig();

describe('technical-seo.missing-meta-description', () => {
  it('reports a missing meta description', async () => {
    const findings = await findingsFor(missingMetaDescriptionRule, pageOnly({ metaDescription: null }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
  });

  it('reports an empty meta description', async () => {
    const findings = await findingsFor(missingMetaDescriptionRule, pageOnly({ metaDescription: '' }));
    expect(findings).toHaveLength(1);
  });

  it('does not report uncollected or valid descriptions', async () => {
    expect(await findingsFor(missingMetaDescriptionRule, pageOnly({ metaDescription: undefined }))).toEqual([]);
    expect(await findingsFor(missingMetaDescriptionRule, pageOnly())).toEqual([]);
  });
});

describe('technical-seo.short-meta-description', () => {
  it('warns for a short description', async () => {
    const findings = await findingsFor(createShortMetaDescriptionRule(config), pageOnly({ metaDescription: 'Plumbing services.' }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('passes compliant descriptions and custom thresholds', async () => {
    expect(await findingsFor(createShortMetaDescriptionRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(
      createShortMetaDescriptionRule({ ...config, metaDescriptionMinLength: 10 }),
      pageOnly({ metaDescription: 'Plumbing services.' }),
    )).toEqual([]);
  });
});

describe('technical-seo.long-meta-description', () => {
  it('warns for a long description', async () => {
    const findings = await findingsFor(createLongMetaDescriptionRule(config), pageOnly({ metaDescription: 'A'.repeat(200) }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('passes compliant descriptions and custom thresholds', async () => {
    expect(await findingsFor(createLongMetaDescriptionRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(
      createLongMetaDescriptionRule({ ...config, metaDescriptionMaxLength: 300 }),
      pageOnly({ metaDescription: 'A'.repeat(200) }),
    )).toEqual([]);
  });
});

describe('technical-seo.duplicate-meta-descriptions', () => {
  it('reports duplicated descriptions', async () => {
    const data = makeData({
      pages: [
        makePage({ url: 'https://acme.example/' }),
        makePage({ url: 'https://acme.example/about', mainContentHash: 'hash-about' }),
      ],
    });
    const findings = await findingsFor(duplicateMetaDescriptionsRule, data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('passes unique descriptions and uncollected evidence', async () => {
    const unique = makeData({
      pages: [
        makePage({ url: 'https://acme.example/' }),
        makePage({ url: 'https://acme.example/about', metaDescription: 'Learn who we are, how we work and why local homeowners trust Acme Plumbing.', mainContentHash: 'x' }),
      ],
    });
    expect(await findingsFor(duplicateMetaDescriptionsRule, unique)).toEqual([]);
    expect(await findingsFor(duplicateMetaDescriptionsRule, makeData())).toEqual([]);
  });
});
