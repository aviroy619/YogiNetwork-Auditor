import { describe, expect, it } from 'vitest';
import {
  inconsistentConsentStateRule,
  missingConsentInterfaceRule,
  trackingBeforeConsentRule,
} from '../src/index.js';
import { findingsFor, pageOnly } from './fixtures.js';

describe('tracking.missing-consent-interface', () => {
  it('warns when tracking runs without a recognized consent interface', async () => {
    const findings = await findingsFor(missingConsentInterfaceRule, pageOnly({
      consent: { detected: false },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.metadata?.trackingState).toBe('manual-review');
    expect(findings[0]?.evidence.some((item) => item.value?.includes('not a legal compliance conclusion'))).toBe(true);
  });

  it('passes detected interfaces, pages without tracking and uncollected consent', async () => {
    expect(await findingsFor(missingConsentInterfaceRule, pageOnly())).toEqual([]);
    expect(await findingsFor(missingConsentInterfaceRule, pageOnly({
      consent: { detected: false },
      tags: [],
      requests: [],
    }))).toEqual([]);
    expect(await findingsFor(missingConsentInterfaceRule, pageOnly({ consent: undefined }))).toEqual([]);
    expect(await findingsFor(missingConsentInterfaceRule, pageOnly({ consent: { detected: null } }))).toEqual([]);
  });
});

describe('tracking.before-consent', () => {
  it('reports measured requests before consent', async () => {
    const findings = await findingsFor(trackingBeforeConsentRule, pageOnly({
      consent: { detected: true, recorded: 'unknown', beforeConsentRequests: 2 },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.metadata?.trackingState).toBe('observed');
    expect(findings[0]?.evidence.some((item) => item.value === '2')).toBe(true);
  });

  it('derives pre-consent requests from request evidence', async () => {
    const findings = await findingsFor(trackingBeforeConsentRule, pageOnly({
      consent: { detected: true, recorded: 'granted' },
      requests: [{ provider: 'ga4', url: 'https://www.google-analytics.com/g/collect', consentGranted: false }],
    }));
    expect(findings).toHaveLength(1);
  });

  it('passes zero pre-consent requests and uncollected consent', async () => {
    expect(await findingsFor(trackingBeforeConsentRule, pageOnly())).toEqual([]);
    expect(await findingsFor(trackingBeforeConsentRule, pageOnly({ consent: undefined }))).toEqual([]);
    expect(await findingsFor(trackingBeforeConsentRule, pageOnly({
      consent: { detected: true, recorded: 'unknown' },
      requests: [],
    }))).toEqual([]);
  });
});

describe('tracking.consent-inconsistency', () => {
  it('reports requests observed while consent is denied', async () => {
    const findings = await findingsFor(inconsistentConsentStateRule, pageOnly({
      consent: { detected: true, recorded: 'denied', requestsWhileDenied: 3 },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metadata?.trackingState).toBe('observed');
    expect(findings[0]?.evidence.some((item) => item.value === '3')).toBe(true);
  });

  it('derives denied-state requests from request evidence', async () => {
    const findings = await findingsFor(inconsistentConsentStateRule, pageOnly({
      consent: { detected: true, recorded: 'denied' },
      requests: [{ provider: 'ga4', url: 'https://www.google-analytics.com/g/collect', consentGranted: false }],
    }));
    expect(findings).toHaveLength(1);
  });

  it('reports gating while consent is granted as unverified', async () => {
    const findings = await findingsFor(inconsistentConsentStateRule, pageOnly({
      consent: { detected: true, recorded: 'granted', gatingObserved: true },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metadata?.trackingState).toBe('unverified');
  });

  it('passes consistent consent states and uncollected consent', async () => {
    expect(await findingsFor(inconsistentConsentStateRule, pageOnly())).toEqual([]);
    expect(await findingsFor(inconsistentConsentStateRule, pageOnly({ consent: undefined }))).toEqual([]);
    expect(await findingsFor(inconsistentConsentStateRule, pageOnly({
      consent: { detected: true, recorded: 'denied', requestsWhileDenied: 0 },
      requests: [],
    }))).toEqual([]);
  });
});
