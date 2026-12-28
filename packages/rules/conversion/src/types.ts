export type ConversionPageType = 'commercial' | 'pricing' | 'contact' | 'content' | 'other';

export type ViewportName = 'desktop' | 'mobile';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Destination check performed by the platform collector (never by a rule).
 * Rules must not perform network requests.
 */
export interface LinkDestination {
  href: string;
  status?: 'ok' | 'broken' | 'unchecked' | null;
  statusCode?: number | null;
  reason?: string | null;
}

export interface CtaVisibility {
  visible: boolean;
  /** True when part of the element is inside the initial viewport. */
  inViewport?: boolean | null;
  rect?: Rect | null;
}

export interface CtaEvidence {
  selector?: string;
  text?: string;
  href?: string | null;
  primary?: boolean | null;
  destination?: LinkDestination | null;
  /** Per-viewport rendering measurements. */
  visibility?: Partial<Record<ViewportName, CtaVisibility>> | null;
}

export interface LinkEvidence {
  href?: string | null;
  text?: string;
  selector?: string;
  rel?: string | null;
}

export interface ClickableElementEvidence {
  selector?: string;
  text?: string;
  role?: string | null;
  href?: string | null;
  /** True when a click handler was bound (placeholder href may be intentional). */
  hasHandler?: boolean | null;
  disabled?: boolean | null;
}

export interface ContactEvidence {
  phones?: readonly string[] | null;
  emails?: readonly string[] | null;
  address?: string | null;
  contactLinks?: readonly LinkEvidence[] | null;
}

export interface FormFieldEvidence {
  name?: string;
  id?: string;
  type?: string | null;
  label?: string | null;
  ariaLabel?: string | null;
  ariaLabelledBy?: string | null;
  placeholder?: string | null;
  required?: boolean | null;
  ariaRequired?: boolean | null;
  /** Visible required marker (asterisk, "required" text). */
  requiredIndicator?: boolean | null;
  collectsPersonalData?: boolean | null;
}

export interface SubmitButtonEvidence {
  text?: string;
  selector?: string;
  visible?: boolean | null;
  disabled?: boolean | null;
}

export interface FormEvidence {
  selector?: string;
  purpose?: 'contact' | 'newsletter' | 'checkout' | 'search' | 'login' | 'other' | null;
  fields?: readonly FormFieldEvidence[] | null;
  /** null = collected and no submit button exists. */
  submitButton?: SubmitButtonEvidence | null;
  privacyPolicyLinkPresent?: boolean | null;
}

export interface InteractiveElementEvidence extends ClickableElementEvidence {
  rect?: Rect | null;
  visible?: boolean | null;
}

export interface ViewportEvidence {
  name: ViewportName;
  width: number;
  height: number;
  /** Measured scroll width minus viewport width; values above tolerance are issues. */
  horizontalOverflowPx?: number | null;
  interactiveElements?: readonly InteractiveElementEvidence[] | null;
}

export interface PopupEvidence {
  kind?: 'cookie' | 'promo' | 'modal' | 'other' | null;
  viewport?: ViewportName | null;
  visible: boolean;
  coversPrimaryContent?: boolean | null;
  dismissible?: boolean | null;
}

export interface StickyElementEvidence {
  kind?: 'header' | 'footer' | 'sticky-cta' | 'other' | null;
  viewport?: ViewportName | null;
  coversContent?: boolean | null;
  coversControls?: boolean | null;
  heightPx?: number | null;
}

export interface TrustSignalsEvidence {
  testimonials?: boolean | null;
  reviews?: boolean | null;
  certifications?: boolean | null;
  guarantees?: boolean | null;
  paymentIcons?: boolean | null;
}

export interface PricingEvidence {
  hasPrices?: boolean | null;
  priceCount?: number | null;
}

/**
 * Conversion evidence collected for one page.
 *
 * Evidence semantics:
 * - `undefined` -> not collected, rules must not report a confirmed issue.
 * - `null` / empty array -> collected and confirmed absent.
 */
export interface ConversionPage {
  url: string;
  isPrimary?: boolean | null;
  pageType?: ConversionPageType | null;
  ctas?: readonly CtaEvidence[] | null;
  links?: readonly LinkEvidence[] | null;
  clickableElements?: readonly ClickableElementEvidence[] | null;
  contact?: ContactEvidence | null;
  forms?: readonly FormEvidence[] | null;
  viewports?: readonly ViewportEvidence[] | null;
  popups?: readonly PopupEvidence[] | null;
  stickyElements?: readonly StickyElementEvidence[] | null;
  trustSignals?: TrustSignalsEvidence | null;
  pricing?: PricingEvidence | null;
}

export interface BusinessContactEvidence {
  phones?: readonly string[] | null;
  emails?: readonly string[] | null;
  address?: string | null;
}

/** Domain data passed to the rules through `context.data.conversion`. */
export interface ConversionData {
  pages: readonly ConversionPage[];
  businessContact?: BusinessContactEvidence | null;
  /** URL of the page hosting the main contact form, when known. */
  contactFormPageUrl?: string | null;
}
