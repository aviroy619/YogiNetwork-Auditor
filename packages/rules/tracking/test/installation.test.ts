import { describe, expect, it } from 'vitest';
import {
  createNoAnalyticsRule,
  duplicateGa4Rule,
  duplicateGtmRule,
  duplicateMetaPixelRule,
  resolveTrackingConfig,
} from '../src/index.js';
import { findingsFor, pageOnly, tag } from './fixtures.js';

const config = resolveTrackingConfig();

describe('tracking.no-analytics-detected', () => {
  it('reports absence within the observed scope as unverified', async () => {
    const findings = await findingsFor(createNoAnalyticsRule(config), pageOnly({ tags: [], requests: [] }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.metadata?.trackingState).toBe('unverified');
    expect(findings[0]?.recommendation).toContain('not proof');
  });

  it('passes recognized analytics and server-side-only setups', async () => {
    expect(await findingsFor(createNoAnalyticsRule(config), pageOnly())).toEqual([]);

    const clarity = pageOnly({
      tags: [tag({ provider: 'clarity', identifier: 'abcdefghij' })],
      requests: [],
    });
    expect(await findingsFor(createNoAnalyticsRule(config), clarity)).toEqual([]);

    const serverSide = pageOnly({ tags: [], requests: [], serverSide: true });
    expect(await findingsFor(createNoAnalyticsRule(config), serverSide)).toEqual([]);
  });

  it('does not report when no tags or requests were collected', async () => {
    expect(await findingsFor(createNoAnalyticsRule(config), pageOnly({ tags: undefined, requests: undefined }))).toEqual([]);
  });
});

describe('duplicate installation rules', () => {
  it('reports duplicate GA4 installations with the same identifier as confirmed', async () => {
    const findings = await findingsFor(duplicateGa4Rule, pageOnly({
      tags: [tag(), tag({ selector: '#second' })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.value === 'G-ABC123XYZ')).toBe(true);
  });

  it('treats multiple different GA4 identifiers as heuristic', async () => {
    const findings = await findingsFor(duplicateGa4Rule, pageOnly({
      tags: [tag(), tag({ identifier: 'G-OTHER999', selector: '#second' })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('reports duplicate GTM containers', async () => {
    const findings = await findingsFor(duplicateGtmRule, pageOnly({
      tags: [
        tag({ provider: 'gtm', identifier: 'GTM-ABC123', selector: '#gtm1' }),
        tag({ provider: 'gtm', identifier: 'GTM-ABC123', selector: '#gtm2' }),
      ],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metadata?.provider).toBe('gtm');
  });

  it('reports duplicate Meta Pixels', async () => {
    const findings = await findingsFor(duplicateMetaPixelRule, pageOnly({
      tags: [
        tag({ provider: 'meta-pixel', identifier: '123456789012345', selector: '#fb1' }),
        tag({ provider: 'meta-pixel', identifier: '123456789012345', selector: '#fb2' }),
      ],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metadata?.provider).toBe('meta-pixel');
  });

  it('passes single installations, failed tags and uncollected tags', async () => {
    expect(await findingsFor(duplicateGa4Rule, pageOnly())).toEqual([]);
    expect(await findingsFor(duplicateGa4Rule, pageOnly({
      tags: [tag({ state: 'failed' }), tag({ state: 'failed', selector: '#b' })],
    }))).toEqual([]);
    expect(await findingsFor(duplicateGa4Rule, pageOnly({ tags: undefined }))).toEqual([]);
    expect(await findingsFor(duplicateGtmRule, pageOnly({ tags: [tag()] }))).toEqual([]);
  });
});
