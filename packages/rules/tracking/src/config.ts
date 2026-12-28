import type { TrackingProviderDefinition, TrackingProviderType } from './types.js';

export interface TrackingProviderPattern extends TrackingProviderDefinition {
  identifierPattern?: string | null;
}

export interface TrackingConfig {
  /** Provider catalogue (built-in plus configurable providers). */
  providers: readonly TrackingProviderPattern[];
  /** More than this many pageviews per page is suspicious. */
  maxPageviewsPerPage: number;
  /** More than this many conversions for one action is suspicious. */
  maxConversionEventsPerAction: number;
}

export const BUILTIN_TRACKING_PROVIDERS: readonly TrackingProviderPattern[] = [
  { id: 'ga4', name: 'Google Analytics 4', type: 'analytics', identifierPattern: '^G-[A-Z0-9]{4,}$' },
  { id: 'ua', name: 'Universal Analytics (legacy)', type: 'analytics', identifierPattern: '^UA-\\d{4,}-\\d+$' },
  { id: 'gtm', name: 'Google Tag Manager', type: 'tag-manager', identifierPattern: '^GTM-[A-Z0-9]{4,}$' },
  { id: 'google-ads', name: 'Google Ads conversion tracking', type: 'advertising', identifierPattern: '^AW-\\d{6,}$' },
  { id: 'meta-pixel', name: 'Meta Pixel', type: 'advertising', identifierPattern: '^\\d{10,20}$' },
  { id: 'clarity', name: 'Microsoft Clarity', type: 'behavior', identifierPattern: '^[A-Za-z0-9]{8,12}$' },
  { id: 'microsoft-uet', name: 'Microsoft Ads UET', type: 'advertising', identifierPattern: '^\\d{6,10}$' },
  { id: 'linkedin-insight', name: 'LinkedIn Insight Tag', type: 'advertising', identifierPattern: '^\\d{4,10}$' },
  { id: 'tiktok-pixel', name: 'TikTok Pixel', type: 'advertising', identifierPattern: '^[A-Z0-9]{10,}$' },
];

export const DEFAULT_TRACKING_CONFIG: Readonly<TrackingConfig> = {
  providers: BUILTIN_TRACKING_PROVIDERS,
  maxPageviewsPerPage: 1,
  maxConversionEventsPerAction: 1,
};

/** Merges provider overrides (by id) and thresholds. */
export function resolveTrackingConfig(
  overrides: Partial<Omit<TrackingConfig, 'providers'>> & {
    providers?: readonly TrackingProviderPattern[];
  } = {},
): TrackingConfig {
  const byId = new Map(DEFAULT_TRACKING_CONFIG.providers.map((provider) => [provider.id, provider]));
  for (const provider of overrides.providers ?? []) {
    byId.set(provider.id, provider);
  }
  return {
    providers: [...byId.values()],
    maxPageviewsPerPage: overrides.maxPageviewsPerPage ?? DEFAULT_TRACKING_CONFIG.maxPageviewsPerPage,
    maxConversionEventsPerAction:
      overrides.maxConversionEventsPerAction ?? DEFAULT_TRACKING_CONFIG.maxConversionEventsPerAction,
  };
}

export function providerById(
  config: TrackingConfig,
  providerId: string,
): TrackingProviderPattern | undefined {
  return config.providers.find((provider) => provider.id === providerId);
}

export function providerType(
  config: TrackingConfig,
  providerId: string,
): TrackingProviderType | undefined {
  return providerById(config, providerId)?.type;
}
