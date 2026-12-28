export type AxeImpact = 'minor' | 'moderate' | 'serious' | 'critical';

export interface AxeCheckEvidence {
  id?: string | null;
  message?: string | null;
  data?: Readonly<Record<string, unknown>> | null;
}

export interface AxeNodeEvidence {
  /** axe target selectors. */
  target: readonly string[];
  html?: string | null;
  failureSummary?: string | null;
  impact?: AxeImpact | null;
  any?: readonly AxeCheckEvidence[] | null;
  all?: readonly AxeCheckEvidence[] | null;
  none?: readonly AxeCheckEvidence[] | null;
}

/** One normalized axe-core result (violation, pass, incomplete or inapplicable). */
export interface AxeResultEvidence {
  /** Original axe rule id, e.g. "color-contrast". */
  id: string;
  impact?: AxeImpact | null;
  description?: string | null;
  help?: string | null;
  helpUrl?: string | null;
  /** axe tags, including WCAG references such as "wcag2aa" and "wcag143". */
  tags?: readonly string[] | null;
  nodes?: readonly AxeNodeEvidence[] | null;
}

/**
 * Normalized axe-core output. Buckets are optional so absent buckets mean
 * "not collected" rather than "no results".
 */
export interface AxeResultsEvidence {
  violations?: readonly AxeResultEvidence[] | null;
  passes?: readonly AxeResultEvidence[] | null;
  incomplete?: readonly AxeResultEvidence[] | null;
  inapplicable?: readonly AxeResultEvidence[] | null;
  testEngine?: { name?: string | null; version?: string | null } | null;
  url?: string | null;
  timestamp?: string | null;
}

export interface LandmarkEvidence {
  role: string;
  selector?: string | null;
  label?: string | null;
}

export interface DocumentEvidence {
  /** null = lang attribute absent. */
  lang?: string | null;
  /** null = no title element. */
  title?: string | null;
  hasMainLandmark?: boolean | null;
  landmarks?: readonly LandmarkEvidence[] | null;
}

export interface DomElementEvidence {
  selector?: string | null;
  html?: string | null;
  tagName?: string | null;
  role?: string | null;
  /** Computed accessible name ("" = empty). */
  accessibleName?: string | null;
  text?: string | null;
  disabled?: boolean | null;
  aria?: Readonly<Record<string, string | null>> | null;
}

export type KeyboardObservationKind =
  | 'focus'
  | 'trap'
  | 'focus-indicator'
  | 'obscured';

export interface KeyboardObservation {
  kind: KeyboardObservationKind;
  selector?: string | null;
  html?: string | null;
  role?: string | null;
  focusable?: boolean | null;
  reachableByTab?: boolean | null;
  /** False when the focus indicator is absent or invisible. */
  focusVisible?: boolean | null;
  /** Selector of the element covering the focused element. */
  obscuredBy?: string | null;
  trapped?: boolean | null;
  disabled?: boolean | null;
}

export interface MediaEvidence {
  selector?: string | null;
  kind: 'video' | 'audio';
  /** True when captions/subtitles are present. */
  hasCaptions?: boolean | null;
  /** True when the media contains audible content needing captions. */
  applicableCaptions?: boolean | null;
  hasControls?: boolean | null;
  autoplay?: boolean | null;
  muted?: boolean | null;
}

export interface ZoomEvidence {
  zoomPercent?: number | null;
  contentClipped?: boolean | null;
  contentOverlap?: boolean | null;
  horizontalScroll?: boolean | null;
  details?: string | null;
}

export interface FlashEvidence {
  selector?: string | null;
  flashesPerSecond?: number | null;
  areaPercent?: number | null;
  requiresManualReview?: boolean | null;
}

/**
 * Accessibility evidence for one page.
 *
 * Evidence semantics:
 * - `undefined` -> not collected, rules must stay silent.
 * - `null` / empty array -> collected and confirmed absent.
 */
export interface AccessibilityPage {
  url: string;
  axe?: AxeResultsEvidence | null;
  document?: DocumentEvidence | null;
  elements?: readonly DomElementEvidence[] | null;
  keyboard?: readonly KeyboardObservation[] | null;
  media?: readonly MediaEvidence[] | null;
  zoom?: ZoomEvidence | null;
  flashing?: FlashEvidence | null;
}

/** Domain data passed to the rules through `context.data.accessibility`. */
export interface AccessibilityData {
  pages: readonly AccessibilityPage[];
}
