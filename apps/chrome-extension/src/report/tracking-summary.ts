import type { TrackingTagEvidence } from '@yoginetwork/rules-tracking';

/** One detected tracking provider, with each identifier and how many times it is installed. */
export interface TrackingProviderSummary {
  provider: string;
  name: string;
  ids: { id: string | null; count: number }[];
}

const PROVIDER_NAMES: Readonly<Record<string, string>> = {
  'ga4': 'GA4',
  'ua': 'Universal Analytics',
  'gtm': 'GTM',
  'google-ads': 'Google Ads',
  'meta-pixel': 'Meta Pixel',
  'clarity': 'Microsoft Clarity',
  'microsoft-uet': 'Microsoft UET',
  'linkedin-insight': 'LinkedIn Insight',
  'tiktok-pixel': 'TikTok Pixel',
  'cloudflare-insights': 'Cloudflare Insights',
  'site-kit': 'Site Kit',
};

/** Providers the rule catalogue does not track, found by markers in the rendered HTML. */
const HTML_MARKERS: readonly { provider: string; marker: RegExp }[] = [
  { provider: 'cloudflare-insights', marker: /static\.cloudflareinsights\.com\/beacon|data-cf-beacon/gi },
  { provider: 'site-kit', marker: /<meta[^>]+content=["']Site Kit by Google|google_gtagjs-js|googlesitekit/gi },
];

/**
 * Summarises detected tags per provider. Each tag is one installation; tags without an identifier
 * are only listed when the provider has no identified tag, so a stray "dataLayer" mention never
 * shows up as an extra install.
 */
export function summarizeTracking(tags: readonly TrackingTagEvidence[], renderedHtml = ''): TrackingProviderSummary[] {
  const byProvider = new Map<string, Map<string | null, number>>();
  for (const tag of tags) {
    const ids = byProvider.get(tag.provider) ?? new Map<string | null, number>();
    const id = tag.identifier ?? null;
    ids.set(id, (ids.get(id) ?? 0) + 1);
    byProvider.set(tag.provider, ids);
  }
  const result: TrackingProviderSummary[] = [...byProvider.entries()].map(([provider, ids]) => {
    const identified = [...ids.entries()].filter(([id]) => id !== null);
    const entries = identified.length > 0 ? identified : [...ids.entries()];
    return {
      provider,
      name: PROVIDER_NAMES[provider] ?? provider,
      ids: entries.map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count),
    };
  });
  for (const { provider, marker } of HTML_MARKERS) {
    if (byProvider.has(provider)) continue;
    const count = renderedHtml.match(marker)?.length ?? 0;
    if (count > 0) result.push({ provider, name: PROVIDER_NAMES[provider] ?? provider, ids: [{ id: null, count: 1 }] });
  }
  return result;
}
