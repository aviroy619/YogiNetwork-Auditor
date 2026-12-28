import type { Confidence } from '@yoginetwork/contracts';
import type { CrawlPageStatus, CrawlReport, DiscoverySource } from '@yoginetwork/crawler';
import type {
  ConversionData,
  ConversionPage,
  ConversionPageType,
  FormEvidence,
  SubmitButtonEvidence,
} from '@yoginetwork/rules-conversion';
import type {
  BusinessAddress,
  LocalSeoBusiness,
  LocalSeoData,
  LocalSeoPage,
  OpeningHoursPeriod,
  PageLink,
} from '@yoginetwork/rules-local-seo';
import type { PagePerformanceEvidence, PerformanceData } from '@yoginetwork/rules-performance';
import type {
  SchemaData,
  SchemaEntity,
  SchemaPage,
  SchemaPageType,
  SchemaSyntaxError,
  SchemaVisibleContent,
} from '@yoginetwork/rules-schema';
import type { SiteEvidence, TechnicalSeoData, TechnicalSeoPage } from '@yoginetwork/rules-technical-seo';
import type {
  PageTrackingEvidence,
  TrackingData,
  TrackingExpectations,
  TrackingProviderDefinition,
  TrackingTagEvidence,
} from '@yoginetwork/rules-tracking';

/** Where a piece of evidence came from. Kept on the extraction, never turned into a finding here. */
export type EvidenceSource =
  | 'html'
  | 'http-headers'
  | 'crawler'
  | 'json-ld'
  | 'microdata'
  | 'rdfa'
  | 'heuristic';

export interface ExtractionProvenance {
  /** Requested URL recorded by the crawler. */
  url: string;
  finalUrl: string;
  crawlStatus: CrawlPageStatus;
  discovery: DiscoverySource;
  depth: number;
  /** Crawl completion timestamp, used as capture time for the static evidence. */
  capturedAt: string;
  extractor: string;
}

export interface FieldConfidence {
  field: string;
  confidence: Confidence;
  source: EvidenceSource;
  note?: string;
}

export type PageLimitationCode =
  | 'html-unavailable'
  | 'response-truncated'
  | 'not-html'
  | 'static-html-only'
  | 'unsupported-structured-data'
  | 'hours-unparsed'
  | 'incomplete-crawl'
  | 'sitemap-unavailable';

export interface PageLimitation {
  code: PageLimitationCode;
  message: string;
}

export interface ValueWithSource<T> {
  value: T;
  source: EvidenceSource;
  confidence: Confidence;
}

export interface MetadataEvidence {
  titles: readonly ValueWithSource<string>[];
  metaDescriptions: readonly ValueWithSource<string>[];
  canonicalUrls: readonly ValueWithSource<string>[];
  robotsDirectives: readonly ValueWithSource<string>[];
  openGraph: Readonly<Record<string, string>>;
  baseHref: string | null;
  language: string | null;
}

export interface MainContentEvidence {
  selector: string;
  text: string;
  wordCount: number;
  /** Deterministic non-cryptographic fingerprint; null when content is below the hashing threshold. */
  hash: string | null;
  confidence: Confidence;
}

export interface HeadingEvidenceItem {
  level: number;
  text: string;
}

export type LinkKind =
  | 'internal'
  | 'external'
  | 'telephone'
  | 'email'
  | 'whatsapp'
  | 'maps'
  | 'anchor'
  | 'other';

export interface ExtractedLinkEvidence {
  href: string;
  /** Absolute URL when the href resolves; null for non-navigational protocols. */
  resolvedUrl: string | null;
  text: string;
  accessibleName: string | null;
  rel: string | null;
  target: string | null;
  internal: boolean;
  kind: LinkKind;
  selector: string;
}

export interface ExtractedImageEvidence {
  src: string;
  resolvedUrl: string | null;
  /** null = attribute missing, '' = explicitly empty. */
  alt: string | null;
  role: string | null;
  width: string | null;
  height: string | null;
  loading: string | null;
  selector: string;
}

export interface ExtractedResourceEvidence {
  url: string;
  type: 'script' | 'style' | 'image' | 'font' | 'media' | 'other';
  thirdParty: boolean;
  source: 'html';
}

export interface StructuredDataPageEvidence {
  jsonLdBlocks: readonly unknown[];
  entities: readonly SchemaEntity[];
  syntaxErrors: readonly SchemaSyntaxError[];
  formatsFound: readonly ('json-ld' | 'microdata' | 'rdfa')[];
  confidence: Confidence;
}

export interface BusinessEvidence {
  name: ValueWithSource<string> | null;
  address: ValueWithSource<BusinessAddress | string> | null;
  phones: readonly ValueWithSource<string>[];
  emails: readonly ValueWithSource<string>[];
  openingHours: readonly OpeningHoursPeriod[];
  hoursRaw: readonly string[];
  mapsLinks: readonly PageLink[];
  telLinks: readonly PageLink[];
  whatsappLinks: readonly PageLink[];
}

export interface ContactPageEvidence {
  contactPageUrls: readonly string[];
  telephones: readonly string[];
  emails: readonly string[];
  whatsappLinks: readonly PageLink[];
  mapsLinks: readonly PageLink[];
  hasContactForm: boolean;
}

export interface CtaExtractionEvidence {
  selector: string;
  text: string;
  href: string | null;
  primary: boolean;
  confidence: Confidence;
  /** Static HTML cannot prove visibility; always undefined here. */
  visibility?: undefined;
}

export interface FormExtractionEvidence {
  form: FormEvidence;
  submitButton: SubmitButtonEvidence | null;
  confidence: Confidence;
}

export interface AnalyticsScriptEvidence {
  scriptUrl: string | null;
  inline: boolean;
  async: boolean | null;
  defer: boolean | null;
  provider: string | null;
  selector: string;
}

export interface AnalyticsPageEvidence {
  tags: readonly TrackingTagEvidence[];
  scripts: readonly AnalyticsScriptEvidence[];
  inlineSamples: readonly string[];
  confidence: Confidence;
  /** Tags are only ever detected as installed from HTML; firing/loading is never claimed. */
  note: string;
}

export interface PerformanceExtractionEvidence {
  ttfbMs: number | null;
  responseSizeBytes: number | null;
  statusCode: number | null;
  contentType: string | null;
  contentEncoding: string | null;
  cacheControl: string | null;
  resourceCounts: Readonly<Record<string, number>>;
}

export interface HtmlPageDetails {
  metadata: MetadataEvidence;
  mainContent: MainContentEvidence;
  headings: readonly HeadingEvidenceItem[];
  links: readonly ExtractedLinkEvidence[];
  images: readonly ExtractedImageEvidence[];
  resources: readonly ExtractedResourceEvidence[];
  structuredData: StructuredDataPageEvidence;
  business: BusinessEvidence;
  contact: ContactPageEvidence;
  ctas: readonly CtaExtractionEvidence[];
  forms: readonly FormExtractionEvidence[];
  analytics: AnalyticsPageEvidence;
  performance: PerformanceExtractionEvidence;
  /** Static heuristic page classification, recorded with its confidence. */
  pageType: { conversion: ConversionPageType; schema: SchemaPageType; confidence: Confidence };
  visible: SchemaVisibleContent;
}

export interface HtmlPageEvidence {
  url: string;
  finalUrl: string;
  provenance: ExtractionProvenance;
  limitations: readonly PageLimitation[];
  fieldConfidence: readonly FieldConfidence[];
  details: HtmlPageDetails;
  /** Rule-ready evidence for this page (same shapes the rules already consume). */
  technicalSeo: TechnicalSeoPage;
  localSeo: LocalSeoPage;
  conversion: ConversionPage;
  schema: SchemaPage;
  tracking: PageTrackingEvidence;
  performance: PagePerformanceEvidence;
}

export interface DuplicateGroup {
  /** Raw representative value. */
  value: string;
  normalized: string;
  pages: readonly string[];
  confidence: Confidence;
}

export interface LinkGraphNode {
  url: string;
  depth: number;
  discovery: DiscoverySource;
  inbound: readonly string[];
  outboundInternal: readonly string[];
  /** True only when crawl coverage is sufficient and no inbound internal link exists. */
  orphanCandidate: boolean;
}

export interface LinkGraphEdge {
  from: string;
  to: string;
  anchors: readonly string[];
}

export interface LinkGraphEvidence {
  nodes: readonly LinkGraphNode[];
  edges: readonly LinkGraphEdge[];
}

export interface CanonicalRelation {
  url: string;
  /** Raw canonical value from the page. */
  canonical: string;
  resolvedCanonical: string | null;
  targetCrawled: boolean;
  targetStatusCode: number | null;
  targetNoindex: boolean | null;
  sitemapListed: boolean;
  sitemapListsDifferentUrl: boolean;
  inCycle: boolean;
  chain: readonly string[];
}

export interface BusinessFieldObservation {
  field: 'name' | 'address' | 'phone';
  value: string;
  pages: readonly string[];
}

export interface BusinessConsistencyEvidence {
  observations: readonly BusinessFieldObservation[];
  conflicts: readonly BusinessFieldObservation[];
}

export interface SitemapEntryEvidence {
  url: string;
  statusCode: number | null;
  noindex: boolean | null;
  canonicalUrl: string | null;
}

export interface SitemapAggregationEvidence {
  /** True when a urlset was fetched and its <loc> values are available. */
  reported: boolean;
  urlsetCount: number;
  entries: readonly SitemapEntryEvidence[];
  crawledNotListed: readonly string[];
  listedNotCrawled: readonly string[];
}

export interface OrphanEvidence {
  /** Orphan detection is only meaningful when the crawl covered the scope. */
  eligible: boolean;
  reason: string;
  candidates: readonly string[];
}

export interface CrossPageAggregation {
  duplicateTitles: readonly DuplicateGroup[];
  duplicateMetaDescriptions: readonly DuplicateGroup[];
  duplicateMainContent: readonly DuplicateGroup[];
  linkGraph: LinkGraphEvidence;
  canonicals: readonly CanonicalRelation[];
  business: BusinessConsistencyEvidence;
  sitemap: SitemapAggregationEvidence;
  orphans: OrphanEvidence;
}

export interface HtmlSiteEvidence {
  technicalSeo: SiteEvidence;
  /** Only passed through from caller settings; never inferred. */
  schemaOrganizationExpected: boolean | null;
  schemaBreadcrumbsExpected: boolean | null;
  business: LocalSeoBusiness | null;
  conversion: {
    businessContact: ConversionData['businessContact'];
    contactFormPageUrl: string | null;
  };
  tracking: {
    expectations: TrackingExpectations | null;
    providers: readonly TrackingProviderDefinition[] | null;
  };
}

export interface UnverifiedCheck {
  id: string;
  description: string;
  requiredSource: 'browser' | 'lighthouse' | 'field-data';
  reason: string;
}

/** Exactly the data keys the existing audit rules read from `context.data`. */
export interface CollectorAuditData extends Record<string, unknown> {
  technicalSeo: TechnicalSeoData;
  localSeo: LocalSeoData;
  conversion: ConversionData;
  schema: SchemaData;
  tracking: TrackingData;
  performance: PerformanceData;
}

export interface HtmlEvidenceDataset {
  target: { url: string; finalUrl: string | null };
  extractor: string;
  collectedAt: string;
  crawl: {
    status: CrawlReport['status'];
    completionReasons: readonly string[];
    coverage: CrawlReport['coverage'];
    robots: CrawlReport['robots'];
    sitemaps: CrawlReport['sitemaps'];
  };
  pages: readonly HtmlPageEvidence[];
  site: HtmlSiteEvidence;
  aggregation: CrossPageAggregation;
  limitations: readonly PageLimitation[];
  unverified: readonly UnverifiedCheck[];
  auditData: CollectorAuditData;
}

export interface HtmlCollectorOptions {
  /** Business profile supplied by settings; never guessed from the page. */
  business?: LocalSeoBusiness | null;
  trackingExpectations?: TrackingExpectations | null;
  trackingProviders?: readonly TrackingProviderDefinition[] | null;
  /** Expected Organization/Breadcrumb markup, from settings only. */
  schemaOrganizationExpected?: boolean;
  schemaBreadcrumbsExpected?: boolean;
  /** Main content selectors, tried in order. */
  mainContentSelectors?: readonly string[];
  /** Main content below this word count is not hashed (prevents empty-page duplicate claims). */
  minWordsForContentHash?: number;
  extractorVersion?: string;
}
