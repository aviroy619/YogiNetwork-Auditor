import type { Rect } from '@yoginetwork/rules-conversion';
import type { ResourceType } from '@yoginetwork/rules-performance';

export type BrowserViewportName = 'desktop' | 'mobile';

export interface BrowserViewport {
  name: BrowserViewportName;
  width: number;
  height: number;
  deviceScaleFactor?: number;
  isMobile?: boolean;
}

export interface BrowserDomOptions {
  viewport: BrowserViewport;
  /** Cap for interactive elements and overlaps retained. */
  maxInteractiveElements?: number;
  maxOverlaps?: number;
  /** Cap for rendered HTML retained (characters). */
  maxRenderedHtmlChars?: number;
  /** Cap for inner text retained (characters). */
  maxTextChars?: number;
  /** Cap for performance resource entries retained. */
  maxResourceEntries?: number;
}

export interface BrowserProvenance {
  source: 'browser-dom';
  url: string;
  viewport: BrowserViewportName;
  capturedAt: string;
  userAgent: string;
}

export interface BrowserLimitation {
  code:
    | 'no-main-content'
    | 'rendered-html-truncated'
    | 'text-truncated'
    | 'resource-timing-unavailable'
    | 'resource-timing-truncated'
    | 'performance-api-unavailable'
    | 'cross-origin-sizes-unavailable';
  message: string;
}

export interface BrowserElementBase {
  selector: string;
  tag: string;
  text: string;
  rect: Rect;
  /** Rendered by CSS (display/visibility/opacity/size). */
  visible: boolean;
  /** Intersects the configured viewport rectangle. */
  inViewport: boolean | null;
}

export interface BrowserHeadingEvidence extends BrowserElementBase {
  level: number;
}

export interface BrowserLinkEvidence extends BrowserElementBase {
  href: string;
  resolvedUrl: string | null;
  accessibleName: string | null;
  rel: string | null;
  target: string | null;
  internal: boolean;
}

export interface BrowserBusinessEvidence {
  names: readonly string[];
  addresses: readonly string[];
  phones: readonly string[];
  emails: readonly string[];
  hoursRaw: readonly string[];
  mapsLinks: readonly string[];
  telLinks: readonly string[];
  whatsappLinks: readonly string[];
}

export interface BrowserStructuredDataEvidence {
  jsonLd: readonly unknown[];
  jsonLdParseErrors: number;
  microdataScopes: number;
  rdfaScopes: number;
  /** JSON-LD types observed, useful for provenance/debugging. */
  types: readonly string[];
}

export interface BrowserCtaMeasurement {
  selector: string;
  text: string;
  href: string | null;
  primary: boolean;
  visible: boolean;
  inViewport: boolean;
  rect: Rect;
}

export interface BrowserInteractiveMeasurement {
  selector: string;
  tag: string;
  role: string | null;
  text: string;
  href: string | null;
  visible: boolean;
  disabled: boolean;
  rect: Rect;
}

export interface BrowserOverlapEvidence {
  selectorA: string;
  selectorB: string;
  /** Intersection relative to the smaller element (0..1). */
  ratio: number;
}

export interface BrowserPopupEvidence {
  selector: string;
  kind: 'cookie' | 'promo' | 'modal' | 'other';
  visible: boolean;
  rect: Rect;
  coversPrimaryContent: boolean;
  dismissible: boolean;
}

export interface BrowserStickyEvidence {
  selector: string;
  kind: 'header' | 'footer' | 'sticky-cta' | 'other';
  position: 'fixed' | 'sticky';
  visible: boolean;
  rect: Rect;
  heightPx: number;
  coversContent: boolean;
  coversControls: boolean;
}

export interface BrowserFormFieldMeasurement {
  name: string | null;
  id: string | null;
  type: string;
  label: string | null;
  ariaLabel: string | null;
  ariaLabelledBy: string | null;
  accessibleName: string | null;
  placeholder: string | null;
  required: boolean;
  ariaRequired: boolean;
  visible: boolean;
  rect: Rect;
}

export interface BrowserSubmitMeasurement {
  selector: string;
  text: string;
  visible: boolean;
  disabled: boolean;
  rect: Rect;
}

export interface BrowserFormMeasurement {
  selector: string;
  purpose: 'contact' | 'newsletter' | 'checkout' | 'search' | 'login' | 'other';
  visible: boolean;
  rect: Rect;
  fields: readonly BrowserFormFieldMeasurement[];
  submitButton: BrowserSubmitMeasurement | null;
  privacyPolicyLinkPresent: boolean;
}

export interface BrowserImageMeasurement {
  src: string;
  currentSrc: string;
  /** null = attribute missing, '' = explicitly empty. */
  alt: string | null;
  role: string | null;
  loading: string | null;
  visible: boolean;
  rect: Rect;
  naturalWidth: number;
  naturalHeight: number;
  renderedWidth: number;
  renderedHeight: number;
  complete: boolean;
  loaded: boolean;
}

export interface BrowserConsentControl {
  selector: string;
  text: string;
  kind: 'accept' | 'reject' | 'settings' | 'other';
  visible: boolean;
}

export interface BrowserConsentEvidence {
  /** false = searched and no interface recognized; true = interface found; null = not measurable. */
  detected: boolean | null;
  /** Passive observation only: the collector never clicks a consent control. */
  recorded: 'unknown';
  indicators: readonly string[];
  controls: readonly BrowserConsentControl[];
  rect: Rect | null;
  coversContent: boolean | null;
}

export interface BrowserNavigationTiming {
  ttfbMs: number | null;
  domContentLoadedMs: number | null;
  loadEventMs: number | null;
  durationMs: number | null;
  transferSizeBytes: number | null;
  encodedBodySizeBytes: number | null;
  decodedBodySizeBytes: number | null;
}

export interface BrowserResourceTiming {
  url: string;
  type: ResourceType;
  initiatorType: string;
  startTimeMs: number | null;
  durationMs: number | null;
  transferSizeBytes: number | null;
  encodedBodySizeBytes: number | null;
  decodedBodySizeBytes: number | null;
  thirdParty: boolean;
}

export interface BrowserPaintTiming {
  firstPaintMs: number | null;
  firstContentfulPaintMs: number | null;
}

export interface BrowserPerformanceEvidence {
  navigation: BrowserNavigationTiming | null;
  paint: BrowserPaintTiming;
  resources: readonly BrowserResourceTiming[];
  resourceCount: number;
  resourcesTruncated: boolean;
  /** Buffered browser observations; null when the API or entries are unavailable. */
  lcpMs?: number | null;
  cls?: number | null;
}

export interface BrowserMainContentEvidence {
  selector: string | null;
  text: string;
  rect: Rect | null;
  visible: boolean;
}

export interface BrowserMetaEvidence {
  language: string | null;
  viewport: string | null;
  title: string;
}

export interface BrowserDomEvidence {
  provenance: BrowserProvenance;
  viewport: BrowserViewport;
  url: string;
  title: string;
  renderedHtml: string;
  renderedHtmlTruncated: boolean;
  meta: BrowserMetaEvidence;
  document: {
    scrollWidth: number;
    clientWidth: number;
    scrollHeight: number;
    clientHeight: number;
    horizontalOverflowPx: number;
  };
  mainContent: BrowserMainContentEvidence;
  bodyText: string;
  headings: readonly BrowserHeadingEvidence[];
  links: readonly BrowserLinkEvidence[];
  business: BrowserBusinessEvidence;
  structuredData: BrowserStructuredDataEvidence;
  ctas: readonly BrowserCtaMeasurement[];
  interactiveElements: readonly BrowserInteractiveMeasurement[];
  overlaps: readonly BrowserOverlapEvidence[];
  popups: readonly BrowserPopupEvidence[];
  stickyElements: readonly BrowserStickyEvidence[];
  forms: readonly BrowserFormMeasurement[];
  images: readonly BrowserImageMeasurement[];
  consent: BrowserConsentEvidence;
  performance: BrowserPerformanceEvidence;
  limitations: readonly BrowserLimitation[];
}
