import type { CrawlConfig, QueryHandling } from './types.js';

export const DEFAULT_STRIP_QUERY_PARAMS: readonly string[] = [
  'gclid', 'fbclid', 'msclkid', 'yclid', 'dclid',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
  'mc_cid', 'mc_eid', 'ref', 'source', 'campaign',
];

export const DEFAULT_CRAWL_CONFIG: Readonly<CrawlConfig> = {
  mode: 'site',
  maxPages: 100,
  maxDepth: 3,
  concurrency: 2,
  timeoutMs: 15_000,
  minHostDelayMs: 250,
  maxRetries: 2,
  maxRetryDelayMs: 10_000,
  maxRedirects: 5,
  maxResponseBytes: 5 * 1024 * 1024,
  queryHandling: 'strip-tracking',
  stripQueryParams: DEFAULT_STRIP_QUERY_PARAMS,
  maxQueryVariantsPerPath: 5,
  maxDateSegmentsUrls: 50,
  allowPrivateAddresses: false,
  allowedHosts: [],
  userAgent: 'YogiNetworkAuditor/0.1 (+https://yoginetwork.com)',
  respectRobotsTxt: true,
  useSitemaps: true,
  maxSitemaps: 10,
};

export function resolveCrawlConfig(overrides: Partial<CrawlConfig> = {}): CrawlConfig {
  const merged = {
    ...DEFAULT_CRAWL_CONFIG,
    ...overrides,
    stripQueryParams: overrides.stripQueryParams ?? DEFAULT_CRAWL_CONFIG.stripQueryParams,
    allowedHosts: overrides.allowedHosts ?? DEFAULT_CRAWL_CONFIG.allowedHosts,
  };
  return {
    ...merged,
    maxPages: Math.max(1, Math.floor(merged.maxPages)),
    maxDepth: Math.max(0, Math.floor(merged.maxDepth)),
    concurrency: Math.min(10, Math.max(1, Math.floor(merged.concurrency))),
    timeoutMs: Math.max(1, Math.floor(merged.timeoutMs)),
    minHostDelayMs: Math.max(0, Math.floor(merged.minHostDelayMs)),
    maxRetries: Math.max(0, Math.floor(merged.maxRetries)),
    maxRetryDelayMs: Math.max(0, Math.floor(merged.maxRetryDelayMs)),
    maxRedirects: Math.max(0, Math.floor(merged.maxRedirects)),
    maxResponseBytes: Math.max(1, Math.floor(merged.maxResponseBytes)),
    maxQueryVariantsPerPath: Math.max(1, Math.floor(merged.maxQueryVariantsPerPath)),
    maxDateSegmentsUrls: Math.max(0, Math.floor(merged.maxDateSegmentsUrls)),
    maxSitemaps: Math.max(0, Math.floor(merged.maxSitemaps)),
  };
}

const DATE_SEGMENT = /(?:^|\/)(?:19|20)\d{2}(?:\/(?:0?[1-9]|1[0-2]))?(?:\/(?:0?[1-9]|[12]\d|3[01]))?(?:\/|$)/;

export function hasDateSegments(url: string): boolean {
  try {
    return DATE_SEGMENT.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

function applyQueryPolicy(url: URL, config: Pick<CrawlConfig, 'queryHandling' | 'stripQueryParams'>): void {
  const handling: QueryHandling = config.queryHandling;
  if (handling === 'keep') {
    return;
  }
  if (handling === 'strip-all') {
    url.search = '';
    return;
  }
  const strip = new Set([
    ...DEFAULT_STRIP_QUERY_PARAMS.map((name) => name.toLowerCase()),
    ...config.stripQueryParams.map((name) => name.toLowerCase()),
  ]);
  const kept = new URLSearchParams();
  for (const [name, value] of url.searchParams.entries()) {
    if (!strip.has(name.toLowerCase()) && !name.toLowerCase().startsWith('utm_')) {
      kept.append(name, value);
    }
  }
  const serialized = kept.toString();
  url.search = serialized === '' ? '' : `?${serialized}`;
}

/** Normalizes a URL: lowercase host, removes fragments, applies the query policy. */
export function normalizeUrl(
  input: string,
  base?: string,
  config?: Pick<CrawlConfig, 'queryHandling' | 'stripQueryParams'>,
): string | undefined {
  let parsed: URL;
  try {
    parsed = new URL(input, base);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return undefined;
  }
  parsed.hash = '';
  if (config !== undefined) {
    applyQueryPolicy(parsed, config);
  }
  return parsed.toString();
}

/** Comparison key used for duplicate prevention. */
export function urlKey(url: string): string {
  const parsed = new URL(url);
  const path = parsed.pathname.replace(/\/+$/, '') || '/';
  return `${parsed.protocol}//${parsed.host.toLowerCase()}${path}${parsed.search}`;
}

export function sameHostname(a: string, b: string): boolean {
  try {
    return new URL(a).hostname.toLowerCase() === new URL(b).hostname.toLowerCase();
  } catch {
    return false;
  }
}

export function originOf(url: string): string {
  return new URL(url).origin;
}

export function resolveLocation(baseUrl: string, location: string): string | undefined {
  try {
    const resolved = new URL(location, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return undefined;
    }
    resolved.hash = '';
    return resolved.toString();
  } catch {
    return undefined;
  }
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}
