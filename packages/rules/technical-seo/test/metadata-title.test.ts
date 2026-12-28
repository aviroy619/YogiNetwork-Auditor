import { describe, expect, it } from 'vitest';
import {
  createLongTitleRule,
  createShortTitleRule,
  duplicateTitlesRule,
  emptyTitleRule,
  missingTitleRule,
  resolveTechnicalSeoConfig,
} from '../src/index.js';
import { findingsFor, makeData, makePage, pageOnly } from './fixtures.js';

const config = resolveTechnicalSeoConfig();

describe('technical-seo.missing-title', () => {
  it('reports a missing title element as a confirmed issue', async () => {
    const findings = await findingsFor(missingTitleRule, pageOnly({ title: null }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.severity).toBe('high');
  });

  it('does not confuse empty titles or uncollected evidence with a missing element', async () => {
    expect(await findingsFor(missingTitleRule, pageOnly({ title: '' }))).toEqual([]);
    expect(await findingsFor(missingTitleRule, pageOnly({ title: undefined }))).toEqual([]);
    expect(await findingsFor(missingTitleRule, pageOnly())).toEqual([]);
  });
});

describe('technical-seo.empty-title', () => {
  it('reports empty and whitespace-only titles', async () => {
    const findings = await findingsFor(emptyTitleRule, pageOnly({ title: '   ' }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('ignores missing elements and valid titles', async () => {
    expect(await findingsFor(emptyTitleRule, pageOnly({ title: null }))).toEqual([]);
    expect(await findingsFor(emptyTitleRule, pageOnly())).toEqual([]);
  });
});

describe('technical-seo.short-title', () => {
  it('warns (heuristic) for a short title', async () => {
    const findings = await findingsFor(createShortTitleRule(config), pageOnly({ title: 'Plumber' }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.severity).toBe('low');
    expect(findings[0]?.recommendation).toMatch(/not a ranking/);
  });

  it('passes a compliant title and respects a custom threshold', async () => {
    expect(await findingsFor(createShortTitleRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createShortTitleRule({ ...config, titleMinLength: 5 }), pageOnly({ title: 'Plumber' }))).toEqual([]);
  });

  it('does not report uncollected or empty titles', async () => {
    expect(await findingsFor(createShortTitleRule(config), pageOnly({ title: undefined }))).toEqual([]);
    expect(await findingsFor(createShortTitleRule(config), pageOnly({ title: '' }))).toEqual([]);
  });
});

describe('technical-seo.long-title', () => {
  it('warns (heuristic) for a long title', async () => {
    const findings = await findingsFor(createLongTitleRule(config), pageOnly({ title: 'A'.repeat(80) }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('passes compliant titles and respects a custom threshold', async () => {
    expect(await findingsFor(createLongTitleRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createLongTitleRule({ ...config, titleMaxLength: 200 }), pageOnly({ title: 'A'.repeat(80) }))).toEqual([]);
  });
});

describe('technical-seo.duplicate-titles', () => {
  it('reports a duplicated title across pages', async () => {
    const data = makeData({
      pages: [
        makePage({ url: 'https://acme.example/' }),
        makePage({ url: 'https://acme.example/about', mainContentHash: 'hash-about' }),
      ],
    });
    const findings = await findingsFor(duplicateTitlesRule, data);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.value?.includes('about'))).toBe(true);
  });

  it('passes unique titles, single pages and uncollected titles', async () => {
    expect(await findingsFor(duplicateTitlesRule, makeData())).toEqual([]);
    const unique = makeData({
      pages: [
        makePage({ url: 'https://acme.example/' }),
        makePage({ url: 'https://acme.example/about', title: 'About Acme Plumbing', mainContentHash: 'x' }),
      ],
    });
    expect(await findingsFor(duplicateTitlesRule, unique)).toEqual([]);
    const uncollected = makeData({
      pages: [
        makePage({ url: 'https://acme.example/', title: undefined }),
        makePage({ url: 'https://acme.example/about', title: undefined }),
      ],
    });
    expect(await findingsFor(duplicateTitlesRule, uncollected)).toEqual([]);
  });
});
