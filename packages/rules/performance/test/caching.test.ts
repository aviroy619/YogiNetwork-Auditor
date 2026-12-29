import { describe, expect, it } from 'vitest';
import {
  createShortCacheLifetimeRule,
  missingCachingRule,
  missingCompressionRule,
  resolvePerformanceConfig,
} from '../src/index.js';
import { findingsFor, makeResource, pageOnly } from './fixtures.js';

const config = resolvePerformanceConfig();

describe('performance.missing-compression', () => {
  it('reports compressible resources without encoding', async () => {
    const findings = await findingsFor(missingCompressionRule, pageOnly({
      resources: [makeResource({ contentEncoding: null })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('respects compressed resources, images and uncollected encodings', async () => {
    expect(await findingsFor(missingCompressionRule, pageOnly())).toEqual([]);
    expect(await findingsFor(missingCompressionRule, pageOnly({
      resources: [makeResource({ type: 'image', contentType: 'image/jpeg', contentEncoding: null })],
    }))).toEqual([]);
    expect(await findingsFor(missingCompressionRule, pageOnly({
      resources: [makeResource({ contentEncoding: undefined })],
    }))).toEqual([]);
    expect(await findingsFor(missingCompressionRule, pageOnly({ resources: undefined }))).toEqual([]);
  });
});

describe('performance.missing-caching', () => {
  it('reports static resources without Cache-Control', async () => {
    const findings = await findingsFor(missingCachingRule, pageOnly({
      resources: [makeResource({ cacheControl: null })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('low');
  });

  it('respects present headers, intentional no-store and uncollected headers', async () => {
    expect(await findingsFor(missingCachingRule, pageOnly())).toEqual([]);
    expect(await findingsFor(missingCachingRule, pageOnly({
      resources: [makeResource({ cacheControl: 'no-store' })],
    }))).toEqual([]);
    expect(await findingsFor(missingCachingRule, pageOnly({
      resources: [makeResource({ cacheControl: undefined })],
    }))).toEqual([]);
  });

  it('never reports resources whose headers were not read', async () => {
    expect(await findingsFor(missingCachingRule, pageOnly({
      resources: [makeResource({ cacheControl: null, headersRead: false })],
    }))).toEqual([]);
    expect(await findingsFor(missingCachingRule, pageOnly({
      resources: [makeResource({ cacheControl: null, headersRead: null })],
    }))).toEqual([]);
  });

  it('does not apply to documents', async () => {
    const findings = await findingsFor(missingCachingRule, pageOnly({
      resources: [makeResource({ type: 'document', cacheControl: null })],
    }));
    expect(findings).toEqual([]);
  });
});

describe('performance.short-cache-lifetime', () => {
  it('warns about short max-age and missing max-age', async () => {
    const short = await findingsFor(createShortCacheLifetimeRule(config), pageOnly({
      resources: [makeResource({ cacheControl: 'public, max-age=3600' })],
    }));
    expect(short).toHaveLength(1);
    expect(short[0]?.classification).toBe('heuristic');

    const implicit = await findingsFor(createShortCacheLifetimeRule(config), pageOnly({
      resources: [makeResource({ cacheControl: 'public' })],
    }));
    expect(implicit).toHaveLength(1);
  });

  it('passes long-lived caches, no-store and uncollected headers', async () => {
    expect(await findingsFor(createShortCacheLifetimeRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createShortCacheLifetimeRule(config), pageOnly({
      resources: [makeResource({ cacheControl: 'no-store' })],
    }))).toEqual([]);
    expect(await findingsFor(createShortCacheLifetimeRule(config), pageOnly({
      resources: [makeResource({ cacheControl: undefined })],
    }))).toEqual([]);
  });

  it('honours a custom minimum lifetime', async () => {
    const relaxed = resolvePerformanceConfig({ minCacheLifetimeDays: 0 });
    expect(await findingsFor(createShortCacheLifetimeRule(relaxed), pageOnly({
      resources: [makeResource({ cacheControl: 'public, max-age=3600' })],
    }))).toEqual([]);
  });
});
