import { describe, expect, it } from 'vitest';
import {
  httpClientErrorRule,
  httpServerErrorRule,
  inconsistentTrailingSlashRule,
  mixedContentRule,
  soft404Rule,
} from '../src/index.js';
import { findingsFor, makeData, makePage, pageOnly } from './fixtures.js';

describe('technical-seo.http-4xx', () => {
  it('reports client errors', async () => {
    const findings = await findingsFor(httpClientErrorRule, pageOnly({ statusCode: 404 }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
  });

  it('ignores success, server errors and uncollected status', async () => {
    expect(await findingsFor(httpClientErrorRule, pageOnly())).toEqual([]);
    expect(await findingsFor(httpClientErrorRule, pageOnly({ statusCode: 503 }))).toEqual([]);
    expect(await findingsFor(httpClientErrorRule, pageOnly({ statusCode: undefined }))).toEqual([]);
  });
});

describe('technical-seo.http-5xx', () => {
  it('reports server errors', async () => {
    const findings = await findingsFor(httpServerErrorRule, pageOnly({ statusCode: 503 }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
  });

  it('ignores success and client errors', async () => {
    expect(await findingsFor(httpServerErrorRule, pageOnly())).toEqual([]);
    expect(await findingsFor(httpServerErrorRule, pageOnly({ statusCode: 404 }))).toEqual([]);
  });
});

describe('technical-seo.soft-404', () => {
  it('warns when the collector flags a soft 404', async () => {
    const findings = await findingsFor(soft404Rule, pageOnly({
      soft404: { isSoft404: true, signals: ['not-found-copy'] },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('passes normal pages and uncollected soft-404 state', async () => {
    expect(await findingsFor(soft404Rule, pageOnly())).toEqual([]);
    expect(await findingsFor(soft404Rule, pageOnly({ soft404: undefined }))).toEqual([]);
  });
});

describe('technical-seo.mixed-content', () => {
  it('reports HTTP resources on an HTTPS page', async () => {
    const findings = await findingsFor(mixedContentRule, pageOnly({
      resources: [{ url: 'http://cdn.example/app.js', type: 'script' }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
  });

  it('passes secure resources, HTTP pages and uncollected resources', async () => {
    expect(await findingsFor(mixedContentRule, pageOnly())).toEqual([]);
    expect(await findingsFor(mixedContentRule, pageOnly({
      url: 'http://acme.example/',
      finalUrl: 'http://acme.example/',
      resources: [{ url: 'http://cdn.example/app.js', type: 'script' }],
    }))).toEqual([]);
    expect(await findingsFor(mixedContentRule, pageOnly({ resources: undefined }))).toEqual([]);
  });
});

describe('technical-seo.inconsistent-trailing-slash', () => {
  const variantPage = (url: string, overrides = {}) =>
    makePage({
      url,
      finalUrl: url,
      canonical: url,
      canonicalTarget: { url, statusCode: 200, noindex: false },
      ...overrides,
    });

  it('reports two indexable slash variants of the same path', async () => {
    const data = makeData({
      pages: [
        variantPage('https://acme.example/service'),
        variantPage('https://acme.example/service/', { mainContentHash: 'hash-service-slash' }),
      ],
    });
    const findings = await findingsFor(inconsistentTrailingSlashRule, data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('respects redirects/canonicalisation to one variant', async () => {
    const data = makeData({
      pages: [
        variantPage('https://acme.example/service'),
        makePage({ url: 'https://acme.example/service/', statusCode: 301, finalUrl: 'https://acme.example/service' }),
      ],
    });
    expect(await findingsFor(inconsistentTrailingSlashRule, data)).toEqual([]);
  });

  it('passes distinct paths and root URLs', async () => {
    expect(await findingsFor(inconsistentTrailingSlashRule, makeData())).toEqual([]);
  });
});
