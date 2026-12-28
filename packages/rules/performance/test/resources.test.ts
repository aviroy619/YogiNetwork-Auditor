import { describe, expect, it } from 'vitest';
import {
  createExcessiveCssRule,
  createExcessiveImageBytesRule,
  createExcessiveJavaScriptRule,
  createExcessiveRequestsRule,
  createOversizedImagesRule,
  createSlowThirdPartyRule,
  createTotalPageWeightRule,
  missingImageDimensionsRule,
  resolvePerformanceConfig,
} from '../src/index.js';
import { findingsFor, makeResource, pageOnly } from './fixtures.js';

const config = resolvePerformanceConfig();

describe('page weight rules', () => {
  it('reports excessive total, JS, CSS and image weight as heuristics', async () => {
    const total = await findingsFor(createTotalPageWeightRule(config), pageOnly({
      resources: [makeResource({ transferSizeBytes: 3_000_000 })],
    }));
    expect(total[0]?.classification).toBe('heuristic');

    const js = await findingsFor(createExcessiveJavaScriptRule(config), pageOnly({
      resources: [makeResource({ transferSizeBytes: 700_000 })],
    }));
    expect(js).toHaveLength(1);

    const css = await findingsFor(createExcessiveCssRule(config), pageOnly({
      resources: [makeResource({ type: 'stylesheet', contentType: 'text/css', transferSizeBytes: 200_000 })],
    }));
    expect(css).toHaveLength(1);

    const image = await findingsFor(createExcessiveImageBytesRule(config), pageOnly({
      resources: [makeResource({ type: 'image', contentType: 'image/jpeg', transferSizeBytes: 700_000 })],
    }));
    expect(image).toHaveLength(1);
  });

  it('passes the healthy fixture and skips unmeasured sizes', async () => {
    for (const rule of [
      createTotalPageWeightRule(config),
      createExcessiveJavaScriptRule(config),
      createExcessiveCssRule(config),
      createExcessiveImageBytesRule(config),
    ]) {
      expect(await findingsFor(rule, pageOnly())).toEqual([]);
      expect(await findingsFor(rule, pageOnly({
        resources: [makeResource({ transferSizeBytes: undefined })],
      }))).toEqual([]);
    }
  });

  it('respects custom thresholds', async () => {
    const relaxed = resolvePerformanceConfig({ javascriptBytes: 1_000_000 });
    expect(await findingsFor(createExcessiveJavaScriptRule(relaxed), pageOnly({
      resources: [makeResource({ transferSizeBytes: 700_000 })],
    }))).toEqual([]);
  });
});

describe('performance.excessive-requests', () => {
  it('reports too many requests', async () => {
    const strict = resolvePerformanceConfig({ maxNetworkRequests: 2 });
    const findings = await findingsFor(createExcessiveRequestsRule(strict), pageOnly());
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('passes within the limit and skips uncollected resources', async () => {
    expect(await findingsFor(createExcessiveRequestsRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createExcessiveRequestsRule(config), pageOnly({ resources: undefined }))).toEqual([]);
  });
});

describe('performance.slow-third-party', () => {
  it('reports slow third-party resources', async () => {
    const findings = await findingsFor(createSlowThirdPartyRule(config), pageOnly({
      resources: [makeResource({ thirdParty: true, durationMs: 900 })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.value === 'https://acme.example/app.js')).toBe(true);
  });

  it('passes fast third parties and skips unmeasured durations', async () => {
    expect(await findingsFor(createSlowThirdPartyRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createSlowThirdPartyRule(config), pageOnly({
      resources: [makeResource({ thirdParty: true, durationMs: undefined })],
    }))).toEqual([]);
  });
});

describe('performance.oversized-images', () => {
  it('warns when images exceed the configured area ratio', async () => {
    const findings = await findingsFor(createOversizedImagesRule(config), pageOnly({
      resources: [makeResource({
        type: 'image',
        naturalWidth: 2000,
        naturalHeight: 2000,
        renderedWidth: 200,
        renderedHeight: 200,
      })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('passes appropriate sizes, tracking pixels and unmeasured images', async () => {
    expect(await findingsFor(createOversizedImagesRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createOversizedImagesRule(config), pageOnly({
      resources: [makeResource({
        type: 'image',
        naturalWidth: 4000,
        naturalHeight: 4000,
        renderedWidth: 1,
        renderedHeight: 1,
      })],
    }))).toEqual([]);
    expect(await findingsFor(createOversizedImagesRule(config), pageOnly({
      resources: [makeResource({ type: 'image', naturalWidth: undefined })],
    }))).toEqual([]);
  });
});

describe('performance.missing-image-dimensions', () => {
  it('reports missing width/height attributes', async () => {
    const findings = await findingsFor(missingImageDimensionsRule, pageOnly({
      resources: [makeResource({ type: 'image', hasWidthAttribute: false, hasHeightAttribute: true })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.label === 'width attribute')).toBe(true);
  });

  it('passes sized images and skips uncollected attribute data', async () => {
    expect(await findingsFor(missingImageDimensionsRule, pageOnly())).toEqual([]);
    expect(await findingsFor(missingImageDimensionsRule, pageOnly({
      resources: [makeResource({ type: 'image', hasWidthAttribute: undefined, hasHeightAttribute: undefined })],
    }))).toEqual([]);
  });
});
