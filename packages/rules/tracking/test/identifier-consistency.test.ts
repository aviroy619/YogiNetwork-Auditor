import { describe, expect, it } from 'vitest';
import {
  createInvalidIdentifierRule,
  createTrackingRules,
  inconsistentIdentifiersRule,
  legacyUniversalAnalyticsRule,
  missingExpectedTagsRule,
  resolveTrackingConfig,
} from '../src/index.js';
import { findingsFor, makeData, makePage, tag } from './fixtures.js';

const config = resolveTrackingConfig();
const invalidIdentifier = createInvalidIdentifierRule(config);

const withPage = (overrides = {}) => makeData({ pages: [makePage(overrides)] });

describe('tracking.invalid-identifier', () => {
  it('reports identifiers that do not match the provider format', async () => {
    const findings = await findingsFor(invalidIdentifier, withPage({
      tags: [tag({ identifier: 'not-a-ga4-id' })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.value === 'not-a-ga4-id')).toBe(true);
  });

  it('passes valid identifiers, providers without patterns and uncollected identifiers', async () => {
    expect(await findingsFor(invalidIdentifier, withPage())).toEqual([]);
    expect(await findingsFor(invalidIdentifier, withPage({
      tags: [tag({ identifier: undefined })],
    }))).toEqual([]);
    expect(await findingsFor(invalidIdentifier, withPage({
      tags: [tag({ provider: 'custom-analytics', identifier: 'anything' })],
    }))).toEqual([]);
  });

  it('validates configurable providers supplied with the evidence', async () => {
    const data = makeData({
      providers: [{ id: 'custom-analytics', name: 'Custom Analytics', type: 'analytics', identifierPattern: '^CA-\\d+$' }],
      pages: [makePage({ tags: [tag({ provider: 'custom-analytics', identifier: 'bad' })] })],
    });
    const findings = await findingsFor(invalidIdentifier, data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain('Custom Analytics');
  });
});

describe('tracking.legacy-universal-analytics', () => {
  it('reports legacy UA tags and identifiers', async () => {
    const byProvider = await findingsFor(legacyUniversalAnalyticsRule, withPage({
      tags: [tag({ provider: 'ua', identifier: 'UA-12345-1' })],
    }));
    expect(byProvider).toHaveLength(1);

    const byIdentifier = await findingsFor(legacyUniversalAnalyticsRule, withPage({
      tags: [tag({ identifier: 'UA-12345-2' })],
    }));
    expect(byIdentifier).toHaveLength(1);
    expect(byIdentifier[0]?.classification).toBe('confirmed');
  });

  it('passes GA4 and uncollected tags', async () => {
    expect(await findingsFor(legacyUniversalAnalyticsRule, withPage())).toEqual([]);
    expect(await findingsFor(legacyUniversalAnalyticsRule, withPage({ tags: undefined }))).toEqual([]);
  });
});

describe('tracking.inconsistent-identifiers', () => {
  it('reports different identifiers across pages as heuristic', async () => {
    const data = makeData({
      pages: [
        makePage({ url: 'https://acme.example/' }),
        makePage({ url: 'https://acme.example/about', tags: [tag({ identifier: 'G-OTHER999' })] }),
      ],
    });
    const findings = await findingsFor(inconsistentIdentifiersRule, data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.evidence.some((item) => item.value?.includes('G-OTHER999'))).toBe(true);
  });

  it('passes consistent identifiers and single-page sites', async () => {
    expect(await findingsFor(inconsistentIdentifiersRule, makeData())).toEqual([]);
    const consistent = makeData({
      pages: [
        makePage({ url: 'https://acme.example/' }),
        makePage({ url: 'https://acme.example/about' }),
      ],
    });
    expect(await findingsFor(inconsistentIdentifiersRule, consistent)).toEqual([]);
  });
});

describe('tracking.missing-expected-tags', () => {
  it('reports expected providers missing on a selected page', async () => {
    const data = makeData({
      expectations: { requiredPages: [{ url: 'https://acme.example/', providers: ['ga4', 'meta-pixel'] }] },
      pages: [makePage()],
    });
    const findings = await findingsFor(missingExpectedTagsRule, data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.metadata?.trackingState).toBe('unverified');
    expect(findings[0]?.metadata?.missingProviders).toEqual(['meta-pixel']);
  });

  it('accepts providers evidenced by network requests and server-side pages', async () => {
    const requestOnly = makeData({
      expectations: { requiredPages: [{ url: 'https://acme.example/', providers: ['ga4'] }] },
      pages: [makePage({ tags: [] })],
    });
    expect(await findingsFor(missingExpectedTagsRule, requestOnly)).toEqual([]);

    const serverSide = makeData({
      expectations: { requiredPages: [{ url: 'https://acme.example/', providers: ['meta-pixel'] }] },
      pages: [makePage({ tags: [], requests: [], serverSide: true })],
    });
    expect(await findingsFor(missingExpectedTagsRule, serverSide)).toEqual([]);
  });

  it('skips pages that were not audited and uncollected evidence', async () => {
    const notAudited = makeData({
      expectations: { requiredPages: [{ url: 'https://acme.example/pricing', providers: ['ga4'] }] },
    });
    expect(await findingsFor(missingExpectedTagsRule, notAudited)).toEqual([]);
    expect(await findingsFor(missingExpectedTagsRule, makeData())).toEqual([]);
    expect(await findingsFor(missingExpectedTagsRule, makeData({
      expectations: { requiredPages: [{ url: 'https://acme.example/', providers: ['ga4'] }] },
      pages: [makePage({ tags: undefined, requests: undefined })],
    }))).toEqual([]);
  });
});

describe('configured rule factory', () => {
  it('keeps 20 unique rules', () => {
    const rules = createTrackingRules();
    expect(rules).toHaveLength(20);
    expect(new Set(rules.map((rule) => rule.id)).size).toBe(20);
  });
});
