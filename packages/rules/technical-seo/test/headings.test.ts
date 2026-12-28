import { describe, expect, it } from 'vitest';
import {
  brokenHeadingHierarchyRule,
  duplicateH1Rule,
  emptyHeadingsRule,
  missingH1Rule,
  multipleH1Rule,
} from '../src/index.js';
import { findingsFor, makeData, makePage, pageOnly } from './fixtures.js';

describe('technical-seo.missing-h1', () => {
  it('reports pages without an H1', async () => {
    const findings = await findingsFor(missingH1Rule, pageOnly({ headings: [{ level: 2, text: 'Services' }] }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('reports pages without any headings', async () => {
    expect(await findingsFor(missingH1Rule, pageOnly({ headings: [] }))).toHaveLength(1);
  });

  it('passes pages with an H1 and skips uncollected headings', async () => {
    expect(await findingsFor(missingH1Rule, pageOnly())).toEqual([]);
    expect(await findingsFor(missingH1Rule, pageOnly({ headings: undefined }))).toEqual([]);
  });
});

describe('technical-seo.multiple-h1', () => {
  it('warns (heuristic) for multiple H1 headings', async () => {
    const findings = await findingsFor(multipleH1Rule, pageOnly({
      headings: [{ level: 1, text: 'One' }, { level: 1, text: 'Two' }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.recommendation).toMatch(/not a ranking rule/);
  });

  it('passes a single H1 and skips uncollected headings', async () => {
    expect(await findingsFor(multipleH1Rule, pageOnly())).toEqual([]);
    expect(await findingsFor(multipleH1Rule, pageOnly({ headings: undefined }))).toEqual([]);
  });
});

describe('technical-seo.empty-headings', () => {
  it('reports empty heading text', async () => {
    const findings = await findingsFor(emptyHeadingsRule, pageOnly({
      headings: [{ level: 1, text: 'Title' }, { level: 2, text: '   ' }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('passes filled headings and uncollected evidence', async () => {
    expect(await findingsFor(emptyHeadingsRule, pageOnly())).toEqual([]);
    expect(await findingsFor(emptyHeadingsRule, pageOnly({ headings: undefined }))).toEqual([]);
  });
});

describe('technical-seo.broken-heading-hierarchy', () => {
  it('warns when heading levels skip', async () => {
    const findings = await findingsFor(brokenHeadingHierarchyRule, pageOnly({
      headings: [{ level: 1, text: 'Title' }, { level: 3, text: 'Jump' }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('passes sequential headings', async () => {
    expect(await findingsFor(brokenHeadingHierarchyRule, pageOnly())).toEqual([]);
  });
});

describe('technical-seo.duplicate-h1', () => {
  it('warns when several pages reuse the same H1', async () => {
    const data = makeData({
      pages: [
        makePage({ url: 'https://acme.example/' }),
        makePage({ url: 'https://acme.example/about', mainContentHash: 'x' }),
      ],
    });
    const findings = await findingsFor(duplicateH1Rule, data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('passes unique H1s and uncollected headings', async () => {
    const unique = makeData({
      pages: [
        makePage({ url: 'https://acme.example/' }),
        makePage({
          url: 'https://acme.example/about',
          headings: [{ level: 1, text: 'About us' }],
          mainContentHash: 'x',
        }),
      ],
    });
    expect(await findingsFor(duplicateH1Rule, unique)).toEqual([]);
    const uncollected = makeData({
      pages: [
        makePage({ url: 'https://acme.example/', headings: undefined }),
        makePage({ url: 'https://acme.example/about', headings: undefined }),
      ],
    });
    expect(await findingsFor(duplicateH1Rule, uncollected)).toEqual([]);
  });
});
