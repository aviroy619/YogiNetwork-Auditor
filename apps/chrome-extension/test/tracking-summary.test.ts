import { describe, expect, it } from 'vitest';
import type { TrackingTagEvidence } from '@yoginetwork/rules-tracking';
import { summarizeTracking } from '../src/report/tracking-summary.js';

const tag = (provider: string, identifier: string | null): TrackingTagEvidence => ({ provider, identifier, state: 'installed' });

describe('tracking summary', () => {
  it('counts installs per identifier and hides unidentified duplicates', () => {
    const summary = summarizeTracking([
      tag('ga4', 'G-AAAA1111'), tag('ga4', 'G-AAAA1111'),
      tag('gtm', 'GTM-BBBB'), tag('gtm', 'GTM-BBBB'), tag('gtm', 'GTM-BBBB'), tag('gtm', 'GTM-BBBB'), tag('gtm', null),
    ]);
    expect(summary).toEqual([
      { provider: 'ga4', name: 'GA4', ids: [{ id: 'G-AAAA1111', count: 2 }] },
      { provider: 'gtm', name: 'GTM', ids: [{ id: 'GTM-BBBB', count: 4 }] },
    ]);
  });

  it('detects Cloudflare Insights and Site Kit from the page HTML', () => {
    const html = '<meta name="generator" content="Site Kit by Google 1.2"><script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon="{}"></script>';
    expect(summarizeTracking([], html).map((entry) => entry.name)).toEqual(['Cloudflare Insights', 'Site Kit']);
  });
});
