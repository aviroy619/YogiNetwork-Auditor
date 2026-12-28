/** Result of a collector-side link/resource check (rules never fetch anything). */
export interface CheckEvidence {
  url?: string | null;
  status?: 'ok' | 'broken' | 'unchecked' | null;
  statusCode?: number | null;
}

export interface RedirectEvidence {
  /** Full redirect chain including the requested and final URLs. */
  chain?: readonly string[] | null;
  hops?: number | null;
  loop?: boolean | null;
  /** True when an HTTPS URL redirects to an insecure HTTP URL. */
  httpsToHttp?: boolean | null;
}

export interface RobotsEvidence {
  /** Effective indexing decision. false = page is noindex. */
  index?: boolean | null;
  noindex?: boolean | null;
  directives?: readonly string[] | null;
  /** Collector evaluation of robots.txt for this URL. */
  blockedByRobots?: boolean | null;
  /** True when meta/header directives contradict each other. */
  conflict?: boolean | null;
}

export interface HeadingEvidence {
  level: number;
  text?: string | null;
}

export interface CanonicalTargetEvidence {
  url?: string | null;
  statusCode?: number | null;
  noindex?: boolean | null;
}

export interface TechnicalLinkEvidence {
  href: string;
  text?: string | null;
  /** aria-label / image alt / title used when the anchor text is empty. */
  accessibleName?: string | null;
  rel?: string | null;
  internal?: boolean | null;
  check?: CheckEvidence | null;
  /** Final URL when the link target redirects. */
  redirectedTo?: string | null;
}

export interface ResourceEvidence {
  url: string;
  type?: 'script' | 'style' | 'image' | 'font' | 'media' | 'other' | null;
}

export interface ImageEvidence {
  src: string;
  /** null = no alt attribute, '' = empty attribute. */
  alt?: string | null;
  decorative?: boolean | null;
  role?: string | null;
  check?: CheckEvidence | null;
}

export interface Soft404Evidence {
  isSoft404?: boolean | null;
  signals?: readonly string[] | null;
}

/**
 * Technical SEO evidence for one audited URL.
 *
 * Evidence semantics:
 * - `undefined` -> not collected, rules must not report a confirmed issue.
 * - `null` / empty array -> collected and confirmed absent.
 */
export interface TechnicalSeoPage {
  /** Requested URL. */
  url: string;
  /** URL after redirects. */
  finalUrl?: string | null;
  statusCode?: number | null;
  redirect?: RedirectEvidence | null;
  title?: string | null;
  metaDescription?: string | null;
  headings?: readonly HeadingEvidence[] | null;
  wordCount?: number | null;
  /** Collector-computed hash of the main content, used for exact duplicates. */
  mainContentHash?: string | null;
  robots?: RobotsEvidence | null;
  /** Marked intentionally non-indexable by the site owner/collector. */
  intentionalNoindex?: boolean | null;
  /** null = no canonical tag, '' = empty canonical href. */
  canonical?: string | null;
  canonicalCount?: number | null;
  canonicalTarget?: CanonicalTargetEvidence | null;
  links?: readonly TechnicalLinkEvidence[] | null;
  resources?: readonly ResourceEvidence[] | null;
  images?: readonly ImageEvidence[] | null;
  soft404?: Soft404Evidence | null;
  isOrphan?: boolean | null;
  crawlDepth?: number | null;
}

export interface RobotsTxtEvidence {
  exists?: boolean | null;
  statusCode?: number | null;
  blocksSite?: boolean | null;
}

export interface SitemapUrlEvidence {
  url: string;
  statusCode?: number | null;
  noindex?: boolean | null;
  canonicalUrl?: string | null;
}

export interface SitemapEvidence {
  url?: string | null;
  fetched?: boolean | null;
  statusCode?: number | null;
  urls?: readonly SitemapUrlEvidence[] | null;
}

/** How much of the site the collector actually discovered. */
export interface CrawlCoverageEvidence {
  sufficient?: boolean | null;
  coverageRatio?: number | null;
  pagesDiscovered?: number | null;
  pagesAudited?: number | null;
}

export interface SiteEvidence {
  robotsTxt?: RobotsTxtEvidence | null;
  sitemap?: SitemapEvidence | null;
  crawlCoverage?: CrawlCoverageEvidence | null;
}

/** Domain data passed to the rules through `context.data.technicalSeo`. */
export interface TechnicalSeoData {
  pages: readonly TechnicalSeoPage[];
  site?: SiteEvidence | null;
}
