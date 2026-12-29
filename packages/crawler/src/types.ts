export type CrawlMode = 'single' | 'site';

export type QueryHandling = 'keep' | 'strip-tracking' | 'strip-all';

export type CrawlPageStatus = 'ok' | 'redirected' | 'error' | 'timeout' | 'blocked' | 'skipped';

export type CrawlStatus = 'completed' | 'partial' | 'cancelled' | 'failed';

export type DiscoverySource = 'start' | 'link' | 'sitemap';

export interface CrawlConfig {
  mode: CrawlMode;
  /** Hard cap on fetched pages (default 100). */
  maxPages: number;
  /** Maximum link depth (default 3). */
  maxDepth: number;
  /** Parallel page fetches (default 2). */
  concurrency: number;
  /** Per-request timeout in ms. */
  timeoutMs: number;
  /** Minimum delay between requests to the same host. */
  minHostDelayMs: number;
  maxRetries: number;
  maxRetryDelayMs: number;
  /** Maximum redirect hops followed per page. */
  maxRedirects: number;
  /** Maximum response body bytes retained per page. */
  maxResponseBytes: number;
  queryHandling: QueryHandling;
  /** Additional query parameters removed by "strip-tracking". */
  stripQueryParams: readonly string[];
  /** Distinct query variants crawled per path (infinite-trap guard). */
  maxQueryVariantsPerPath: number;
  /** Cap on URLs with calendar-like path segments. */
  maxDateSegmentsUrls: number;
  /** Allow private/loopback destinations (only for controlled fixtures). */
  allowPrivateAddresses: boolean;
  /** Extra hostnames treated as in-scope. */
  allowedHosts: readonly string[];
  userAgent: string;
  respectRobotsTxt: boolean;
  useSitemaps: boolean;
  maxSitemaps: number;
  signal?: AbortSignal;
  onProgress?: (event: CrawlProgressEvent) => void;
  prioritize?: (url: string) => number;
  shouldEnqueue?: (url: string) => boolean;
}

export interface CrawlLink {
  url: string;
  href: string;
  text?: string | null;
  rel?: string | null;
}

export interface RedirectHop {
  url: string;
  statusCode: number;
  location?: string | null;
}

export interface CrawlPage {
  /** Normalized requested URL. */
  url: string;
  requestedUrl: string;
  finalUrl: string;
  status: CrawlPageStatus;
  statusCode?: number | null;
  error?: string | null;
  contentType?: string | null;
  charset?: string | null;
  ttfbMs?: number | null;
  responseSizeBytes?: number | null;
  truncated?: boolean | null;
  redirectChain: readonly RedirectHop[];
  headers?: Readonly<Record<string, string>>;
  depth: number;
  referrer?: string | null;
  discovery: DiscoverySource;
  links: { internal: readonly CrawlLink[]; external: readonly CrawlLink[] };
  html?: string | null;
}

export interface CrawlCoverage {
  discovered: number;
  crawled: number;
  failed: number;
  blocked: number;
  timedOut: number;
  robotsBlocked: number;
  skipped: number;
  queryTrapSkipped: number;
  calendarTrapSkipped: number;
  outOfScopeSkipped: number;
  maxPagesReached: boolean;
  maxDepthReached: boolean;
}

export interface RobotsReport {
  url: string;
  fetched: boolean;
  statusCode: number | null;
  crawlDelayMs: number | null;
  sitemaps: readonly string[];
  groups: number;
}

export interface SitemapReport {
  url: string;
  type: 'urlset' | 'sitemapindex' | 'error';
  urls: number;
  sitemaps: number;
  /** Raw <loc> values from a urlset, exposed for evidence collectors (no refetch). */
  locations?: readonly string[] | null;
  error?: string | null;
}

export interface CrawlReport {
  startUrl: string;
  startOrigin: string;
  mode: CrawlMode;
  status: CrawlStatus;
  completionReasons: readonly string[];
  pages: readonly CrawlPage[];
  robots: RobotsReport | null;
  sitemaps: readonly SitemapReport[];
  coverage: CrawlCoverage;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
}

export interface CaptureHeaders {
  [name: string]: string;
}

export interface TransportRequest {
  url: string;
  method: 'GET' | 'HEAD';
  headers: Readonly<Record<string, string>>;
  timeoutMs: number;
  maxBytes: number;
  signal?: AbortSignal;
}

export interface TransportResponse {
  url: string;
  statusCode: number;
  headers: Readonly<Record<string, string>>;
  body: Uint8Array;
  ttfbMs: number | null;
  /** True when the body was cut off at the configured size limit. */
  truncated?: boolean | null;
}

/** Injectable HTTP transport (default: Node http/https). */
export interface HttpTransport {
  request(request: TransportRequest): Promise<TransportResponse>;
}

/** Injectable DNS resolver used for SSRF checks. */
export type DnsLookup = (hostname: string) => Promise<readonly string[]>;

export type CrawlProgressEvent =
  | { type: 'start'; url: string }
  | { type: 'robots'; url: string; fetched: boolean }
  | { type: 'sitemap'; url: string; status: 'urlset' | 'sitemapindex' | 'error'; urls: number; sitemaps: number }
  | { type: 'page'; page: CrawlPage; crawled: number; discovered: number; queued: number }
  | { type: 'complete'; status: CrawlStatus; completionReasons: readonly string[] };

export interface CrawlerOptions {
  transport?: HttpTransport;
  dnsLookup?: DnsLookup;
  now?: () => Date;
}
