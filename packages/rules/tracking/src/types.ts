export type TrackingProviderType = 'analytics' | 'tag-manager' | 'advertising' | 'behavior';

/** Lifecycle state of a detected tag. */
export type TrackingState = 'installed' | 'loaded' | 'firing' | 'failed' | 'unverified';

export type TrackingDetection =
  | 'script'
  | 'inline'
  | 'network'
  | 'datalayer'
  | 'server-side'
  | null;

export interface TrackingTagEvidence {
  /** Provider id from the catalogue, e.g. "ga4", "meta-pixel". */
  provider: string;
  /** Measurement/pixel/container identifier. */
  identifier?: string | null;
  detection?: TrackingDetection;
  state: TrackingState;
  selector?: string | null;
  scriptUrl?: string | null;
  /** Whether consent was granted when this tag loaded/fired; null = not measured. */
  consentGranted?: boolean | null;
  blockIndex?: number | null;
  details?: string | null;
}

export interface NetworkObservation {
  url: string;
  /** Provider attributed by the collector, when known. */
  provider?: string | null;
  statusCode?: number | null;
  failed?: boolean | null;
  resourceType?: 'script' | 'beacon' | 'image' | 'xhr' | 'other' | null;
  /** Event names observed in the request (already redacted by the collector). */
  events?: readonly string[] | null;
  consentGranted?: boolean | null;
  thirdParty?: boolean | null;
  method?: string | null;
}

export interface ConsentEvidence {
  /** Whether a consent interface was detected. null = not determined. */
  detected?: boolean | null;
  recorded?: 'granted' | 'denied' | 'unknown' | null;
  /** True when tracking requests were observed to wait for consent. */
  gatingObserved?: boolean | null;
  /** Tracking requests observed before consent was given. */
  beforeConsentRequests?: number | null;
  /** Tracking requests observed while consent was denied. */
  requestsWhileDenied?: number | null;
}

export interface ObservedEventEvidence {
  name: string;
  count?: number | null;
  provider?: string | null;
}

export interface ScriptSampleEvidence {
  /** Script id/selector or position, e.g. "script#wa-config" or "inline script 3". */
  source: string;
  text: string;
}

/** Tracking evidence for one page. */
export interface PageTrackingEvidence {
  url: string;
  tags?: readonly TrackingTagEvidence[] | null;
  requests?: readonly NetworkObservation[] | null;
  consent?: ConsentEvidence | null;
  /**
   * Outgoing tracking payloads for PII scanning: dataLayer pushes or gtag event parameters
   * actually sent. Never inline script source. Raw values are never reported.
   */
  payloadSamples?: readonly string[] | null;
  /**
   * Inline script source next to tracking code. Not a payload: a value here was not observed
   * being sent. `source` names the script (selector or position).
   */
  scriptSamples?: readonly ScriptSampleEvidence[] | null;
  /** Observed pageview events (duplicate detection). */
  pageviewCount?: number | null;
  conversionEvents?: readonly ObservedEventEvidence[] | null;
  /** True when the site uses server-side tagging. */
  serverSide?: boolean | null;
}

export interface RequiredPageExpectation {
  url: string;
  providers: readonly string[];
}

export interface TrackingExpectations {
  /** True when the site owner expects advertising conversion tags. */
  advertisingConversionExpected?: boolean | null;
  ecommerceExpected?: boolean | null;
  purchaseExpected?: boolean | null;
  formConversionExpected?: boolean | null;
  /** Pages where specific providers are expected. */
  requiredPages?: readonly RequiredPageExpectation[] | null;
}

export interface TrackingProviderDefinition {
  id: string;
  name: string;
  type: TrackingProviderType;
  /** Optional identifier validation pattern (source string, e.g. "G-[A-Z0-9]+"). */
  identifierPattern?: string | null;
}

/** Domain data passed to the rules through `context.data.tracking`. */
export interface TrackingData {
  pages: readonly PageTrackingEvidence[];
  expectations?: TrackingExpectations | null;
  /** Additional provider definitions supplied by settings/collector. */
  providers?: readonly TrackingProviderDefinition[] | null;
}
