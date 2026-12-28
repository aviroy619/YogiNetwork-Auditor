export type SchemaFormat = 'json-ld' | 'microdata' | 'rdfa';

export interface SchemaSyntaxError {
  format: SchemaFormat;
  message: string;
  blockIndex?: number | null;
}

/**
 * Format-agnostic structured data entity produced by a collector from JSON-LD,
 * Microdata or RDFa. Nested entities (offers, ratings, list items, addresses)
 * are flattened into the same list with `nested: true`.
 *
 * Evidence semantics:
 * - `undefined` -> not collected, rules must stay silent.
 * - `null` / empty array -> collected and confirmed absent.
 */
export interface SchemaEntity {
  /** @id / itemid. */
  id?: string | null;
  /** @type values. null = collected and no type. */
  types?: readonly string[] | null;
  /** Normalized properties; nested values keep their shape. */
  properties?: Readonly<Record<string, unknown>> | null;
  format?: SchemaFormat | null;
  /** Effective JSON-LD @context. null = missing; undefined = not applicable/uncollected. */
  context?: string | null;
  nested?: boolean | null;
  blockIndex?: number | null;
}

export interface SchemaVisibleContent {
  name?: string | null;
  headline?: string | null;
  price?: number | string | null;
  currency?: string | null;
  ratingValue?: number | null;
  reviewCount?: number | null;
  breadcrumbLabels?: readonly string[] | null;
}

export type SchemaPageType = 'home' | 'about' | 'contact' | 'product' | 'article' | 'category' | 'other';

export interface SchemaPage {
  url: string;
  entities?: readonly SchemaEntity[] | null;
  syntaxErrors?: readonly SchemaSyntaxError[] | null;
  pageType?: SchemaPageType | null;
  /** True when the visible page shows breadcrumb navigation. */
  hasBreadcrumbNavigation?: boolean | null;
  visible?: SchemaVisibleContent | null;
}

export interface SchemaSite {
  /** True when the site is expected to declare Organization markup. */
  organizationExpected?: boolean | null;
  /** True when non-home pages are expected to declare BreadcrumbList markup. */
  breadcrumbsExpected?: boolean | null;
}

/** Domain data passed to the rules through `context.data.schema`. */
export interface SchemaData {
  pages: readonly SchemaPage[];
  site?: SchemaSite | null;
}
