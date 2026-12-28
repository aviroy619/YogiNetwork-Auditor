export type DayOfWeek =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export interface OpeningHoursPeriod {
  day: DayOfWeek;
  /** 24h "HH:MM". */
  opens: string;
  /** 24h "HH:MM". */
  closes: string;
}

export interface BusinessAddress {
  streetAddress?: string;
  addressLocality?: string;
  addressRegion?: string;
  postalCode?: string;
  addressCountry?: string;
  /** Free-form address used when structured parts are unavailable. */
  raw?: string;
}

export interface PageLink {
  href: string;
  text?: string;
}

/**
 * Business information extracted from a single page by a platform collector.
 *
 * Evidence semantics (used to avoid false positives):
 * - `undefined`  -> not collected, rules must not report missing evidence as an issue.
 * - `null` / empty array -> collected and confirmed absent.
 */
export interface LocalSeoPage {
  url: string;
  /** Homepage / contact / about pages that are expected to carry NAP data. */
  isPrimary?: boolean;
  /** Groups pages that belong to the same physical location. */
  locationId?: string | null;
  businessName?: string | null;
  address?: BusinessAddress | string | null;
  phones?: readonly string[] | null;
  links?: readonly PageLink[] | null;
  /** Parsed JSON-LD blocks. */
  jsonLd?: readonly unknown[] | null;
  openingHours?: readonly OpeningHoursPeriod[] | null;
  hasContactForm?: boolean | null;
  /** Page <title> text. */
  title?: string | null;
  /** Text of the page's h1 headings. */
  h1s?: readonly string[] | null;
  /** Visible main-content text, truncated by the collector. */
  visibleText?: string | null;
}

/** Declared business profile (optional, usually from settings). */
export interface LocalSeoBusiness {
  name?: string | null;
  address?: BusinessAddress | string | null;
  phones?: readonly string[] | null;
  /** True when the business intentionally operates several locations. */
  multiLocation?: boolean;
}

/** Domain data passed to the rules through `context.data.localSeo`. */
export interface LocalSeoData {
  business?: LocalSeoBusiness | null;
  pages: readonly LocalSeoPage[];
}
