import { describe, expect, it } from 'vitest';
import {
  createDuplicateConversionsRule,
  createDuplicatePageviewsRule,
  failedTrackingScriptsRule,
  resolveTrackingConfig,
  trackingRequestErrorsRule,
} from '../src/index.js';
import { findingsFor, pageOnly, tag } from './fixtures.js';

const config = resolveTrackingConfig();

describe('tracking.failed-script-request', () => {
  it('reports failed tracking scripts', async () => {
    const findings = await findingsFor(failedTrackingScriptsRule, pageOnly({
      tags: [tag({ state: 'failed', scriptUrl: 'https://www.googletagmanager.com/gtag/js?id=G-ABC123XYZ' })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.label === 'Script URL')).toBe(true);
  });

  it('passes active tags and uncollected tag evidence', async () => {
    expect(await findingsFor(failedTrackingScriptsRule, pageOnly())).toEqual([]);
    expect(await findingsFor(failedTrackingScriptsRule, pageOnly({ tags: undefined }))).toEqual([]);
  });
});

describe('tracking.request-error', () => {
  it('reports failed tracking requests', async () => {
    const findings = await findingsFor(trackingRequestErrorsRule, pageOnly({
      requests: [{
        provider: 'meta-pixel',
        url: 'https://www.facebook.com/tr?id=123456789012345',
        statusCode: 500,
        resourceType: 'image',
        consentGranted: true,
      }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metadata?.trackingState).toBe('observed');
  });

  it('excludes consent-gated requests and uncollected evidence', async () => {
    expect(await findingsFor(trackingRequestErrorsRule, pageOnly({
      requests: [{
        provider: 'ga4',
        url: 'https://www.google-analytics.com/g/collect',
        statusCode: 403,
        consentGranted: false,
      }],
    }))).toEqual([]);
    expect(await findingsFor(trackingRequestErrorsRule, pageOnly({ requests: undefined }))).toEqual([]);
    expect(await findingsFor(trackingRequestErrorsRule, pageOnly({
      requests: [{ url: 'https://example.com/x', statusCode: 500 }],
    }))).toEqual([]);
  });
});

describe('tracking.duplicate-pageviews', () => {
  it('reports more pageviews than configured', async () => {
    const findings = await findingsFor(createDuplicatePageviewsRule(config), pageOnly({ pageviewCount: 3 }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.value === '3')).toBe(true);
  });

  it('passes a single pageview, custom threshold and uncollected counts', async () => {
    expect(await findingsFor(createDuplicatePageviewsRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createDuplicatePageviewsRule(resolveTrackingConfig({ maxPageviewsPerPage: 5 })), pageOnly({ pageviewCount: 3 }))).toEqual([]);
    expect(await findingsFor(createDuplicatePageviewsRule(config), pageOnly({ pageviewCount: undefined }))).toEqual([]);
  });
});

describe('tracking.duplicate-conversion-events', () => {
  it('reports repeated conversions for the same action', async () => {
    const findings = await findingsFor(createDuplicateConversionsRule(config), pageOnly({
      conversionEvents: [
        { name: 'purchase', count: 1, provider: 'ga4' },
        { name: 'purchase', count: 1, provider: 'google-ads' },
      ],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metadata?.event).toBe('purchase');
    expect(findings[0]?.evidence.some((item) => item.value === '2')).toBe(true);
  });

  it('reports a single event whose count exceeds the threshold', async () => {
    const findings = await findingsFor(createDuplicateConversionsRule(config), pageOnly({
      conversionEvents: [{ name: 'generate_lead', count: 4 }],
    }));
    expect(findings).toHaveLength(1);
  });

  it('passes single conversions and uncollected event evidence', async () => {
    expect(await findingsFor(createDuplicateConversionsRule(config), pageOnly())).toEqual([]);
    expect(await findingsFor(createDuplicateConversionsRule(config), pageOnly({
      conversionEvents: [{ name: 'purchase', count: 1 }],
    }))).toEqual([]);
    expect(await findingsFor(createDuplicateConversionsRule(config), pageOnly({
      conversionEvents: undefined,
    }))).toEqual([]);
  });
});
