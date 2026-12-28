import { describe, expect, it } from 'vitest';
import {
  canonicalChainOrLoopRule,
  canonicalToFailedUrlRule,
  canonicalToNoindexRule,
} from '../src/index.js';
import { findingsFor, makeData, makePage, pageOnly } from './fixtures.js';

describe('technical-seo.canonical-to-failed-url', () => {
  it('reports a canonical target with an error status', async () => {
    const findings = await findingsFor(canonicalToFailedUrlRule, pageOnly({
      canonicalTarget: { url: 'https://acme.example/missing', statusCode: 404 },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
  });

  it('passes working targets and uncollected target evidence', async () => {
    expect(await findingsFor(canonicalToFailedUrlRule, pageOnly())).toEqual([]);
    expect(await findingsFor(canonicalToFailedUrlRule, pageOnly({ canonicalTarget: undefined }))).toEqual([]);
  });
});

describe('technical-seo.canonical-to-noindex', () => {
  it('reports a canonical target that is noindexed', async () => {
    const findings = await findingsFor(canonicalToNoindexRule, pageOnly({
      canonicalTarget: { url: 'https://acme.example/secret', statusCode: 200, noindex: true },
    }));
    expect(findings).toHaveLength(1);
  });

  it('passes indexable targets and uncollected target evidence', async () => {
    expect(await findingsFor(canonicalToNoindexRule, pageOnly())).toEqual([]);
    expect(await findingsFor(canonicalToNoindexRule, pageOnly({ canonicalTarget: undefined }))).toEqual([]);
  });
});

describe('technical-seo.canonical-chain-or-loop', () => {
  it('reports a canonical chain across audited pages', async () => {
    const data = makeData({
      pages: [
        makePage({
          url: 'https://acme.example/a',
          finalUrl: 'https://acme.example/a',
          canonical: 'https://acme.example/b',
          canonicalTarget: { url: 'https://acme.example/b', statusCode: 200 },
        }),
        makePage({
          url: 'https://acme.example/b',
          finalUrl: 'https://acme.example/b',
          canonical: 'https://acme.example/c',
          canonicalTarget: { url: 'https://acme.example/c', statusCode: 200 },
          mainContentHash: 'x',
        }),
        makePage({
          url: 'https://acme.example/c',
          finalUrl: 'https://acme.example/c',
          canonical: 'https://acme.example/c',
          canonicalTarget: { url: 'https://acme.example/c', statusCode: 200 },
          mainContentHash: 'y',
        }),
      ],
    });
    const findings = await findingsFor(canonicalChainOrLoopRule, data);
    expect(findings.some((finding) => finding.title.includes('chain'))).toBe(true);
  });

  it('reports a canonical loop once per loop', async () => {
    const data = makeData({
      pages: [
        makePage({
          url: 'https://acme.example/a',
          finalUrl: 'https://acme.example/a',
          canonical: 'https://acme.example/b',
          canonicalTarget: { url: 'https://acme.example/b', statusCode: 200 },
        }),
        makePage({
          url: 'https://acme.example/b',
          finalUrl: 'https://acme.example/b',
          canonical: 'https://acme.example/a',
          canonicalTarget: { url: 'https://acme.example/a', statusCode: 200 },
          mainContentHash: 'x',
        }),
      ],
    });
    const findings = await findingsFor(canonicalChainOrLoopRule, data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
  });

  it('passes self-canonical pages and uncollected canonical state', async () => {
    expect(await findingsFor(canonicalChainOrLoopRule, makeData())).toEqual([]);
    expect(await findingsFor(canonicalChainOrLoopRule, pageOnly({ canonical: undefined }))).toEqual([]);
  });
});
