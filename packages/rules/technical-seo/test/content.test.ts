import { describe, expect, it } from 'vitest';
import {
  createThinContentRule,
  duplicateMainContentRule,
  resolveTechnicalSeoConfig,
} from '../src/index.js';
import { findingsFor, makeData, makePage, pageOnly } from './fixtures.js';

const config = resolveTechnicalSeoConfig();

describe('technical-seo.thin-content', () => {
  it('warns (heuristic) about thin content', async () => {
    const findings = await findingsFor(createThinContentRule(config), pageOnly({ wordCount: 40 }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.recommendation).toMatch(/not a direct ranking factor/);
  });

  it('passes long content, respects custom thresholds and skips uncollected counts', async () => {
    expect(await findingsFor(createThinContentRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createThinContentRule({ ...config, thinContentWordCount: 1000 }), pageOnly())).toHaveLength(1);
    expect(await findingsFor(createThinContentRule(config), pageOnly({ wordCount: undefined }))).toEqual([]);
  });
});

describe('technical-seo.duplicate-main-content', () => {
  it('reports exact duplicate main content', async () => {
    const data = makeData({
      pages: [
        makePage({ url: 'https://acme.example/' }),
        makePage({ url: 'https://acme.example/home', mainContentHash: 'hash-home' }),
      ],
    });
    const findings = await findingsFor(duplicateMainContentRule, data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('passes unique content and skips uncollected hashes', async () => {
    const unique = makeData({
      pages: [
        makePage({ url: 'https://acme.example/' }),
        makePage({ url: 'https://acme.example/about', mainContentHash: 'hash-about' }),
      ],
    });
    expect(await findingsFor(duplicateMainContentRule, unique)).toEqual([]);
    const uncollected = makeData({
      pages: [
        makePage({ url: 'https://acme.example/', mainContentHash: undefined }),
        makePage({ url: 'https://acme.example/about', mainContentHash: undefined }),
      ],
    });
    expect(await findingsFor(duplicateMainContentRule, uncollected)).toEqual([]);
  });
});
