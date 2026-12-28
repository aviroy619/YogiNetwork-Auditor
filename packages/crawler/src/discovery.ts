import type {
  CrawlCoverage,
  CrawlProgressEvent,
  RobotsReport,
  SitemapReport,
} from './types.js';
import type { FetchContext, PageTask } from './fetch-utils.js';
import { crawlDelayFor, parseRobots, type ParsedRobots } from './robots.js';
import { parseSitemap } from './sitemap.js';
import { checkDestination } from './safety.js';
import { normalizeUrl } from './url.js';
import { decodeBody } from './html.js';
import { fetchWithRetries } from './fetch-utils.js';

export async function loadRobots(
  context: FetchContext,
  startOrigin: string,
): Promise<{ file: ParsedRobots | null; report: RobotsReport }> {
  const url = `${startOrigin}/robots.txt`;
  const report: RobotsReport = {
    url,
    fetched: false,
    statusCode: null,
    crawlDelayMs: null,
    sitemaps: [],
    groups: 0,
  };
  if (!context.config.respectRobotsTxt) {
    return { file: null, report };
  }
  let file: ParsedRobots | null = null;
  try {
    const response = await fetchWithRetries(context, url);
    report.statusCode = response.statusCode;
    if (response.statusCode === 200) {
      file = parseRobots(decodeBody(response.body, null));
      report.fetched = true;
      report.groups = file.groups.length;
      report.sitemaps = file.sitemaps;
      const delay = crawlDelayFor(file, context.config.userAgent);
      if (delay !== null) {
        report.crawlDelayMs = delay;
        context.limiter.setBaseDelay(delay);
      }
    }
  } catch {
    report.statusCode = null;
  }
  return { file, report };
}

export interface SitemapDiscoveryOptions {
  context: FetchContext;
  startOrigin: string;
  robotsFile: ParsedRobots | null;
  isInternal: (url: string) => boolean;
  enqueue: (task: PageTask) => boolean;
  coverage: CrawlCoverage;
  reports: SitemapReport[];
  emit: (event: CrawlProgressEvent) => void;
}

/** Discovers sitemaps (including indexes) and enqueues their URLs. */
export async function discoverSitemaps(options: SitemapDiscoveryOptions): Promise<void> {
  const { context, startOrigin, robotsFile, isInternal, enqueue, coverage, reports, emit } = options;
  const candidates: string[] = [...(robotsFile?.sitemaps ?? [])];
  if (candidates.length === 0) {
    candidates.push(`${startOrigin}/sitemap.xml`);
  }
  const seen = new Set<string>();
  let processed = 0;

  while (
    candidates.length > 0
    && processed < context.config.maxSitemaps
    && context.config.signal?.aborted !== true
  ) {
    const candidate = candidates.shift();
    if (candidate === undefined) {
      break;
    }
    const sitemapUrl = normalizeUrl(candidate, startOrigin, context.config);
    if (sitemapUrl === undefined || seen.has(sitemapUrl)) {
      continue;
    }
    seen.add(sitemapUrl);
    processed += 1;
    if (!isInternal(sitemapUrl)) {
      reports.push({ url: sitemapUrl, type: 'error', urls: 0, sitemaps: 0, error: 'out-of-scope' });
      continue;
    }
    if (!context.config.allowPrivateAddresses) {
      const check = await checkDestination(sitemapUrl, context.lookup);
      if (check.blocked) {
        reports.push({
          url: sitemapUrl,
          type: 'error',
          urls: 0,
          sitemaps: 0,
          error: `destination-blocked:${check.reason ?? 'private-address'}`,
        });
        continue;
      }
    }
    let body: Uint8Array;
    try {
      const response = await fetchWithRetries(context, sitemapUrl);
      if (response.statusCode !== 200) {
        reports.push({ url: sitemapUrl, type: 'error', urls: 0, sitemaps: 0, error: `http-${response.statusCode}` });
        continue;
      }
      body = response.body;
    } catch (error) {
      reports.push({
        url: sitemapUrl,
        type: 'error',
        urls: 0,
        sitemaps: 0,
        error: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
    try {
      const parsed = parseSitemap(body);
      reports.push({
        url: sitemapUrl,
        type: parsed.type,
        urls: parsed.urls.length,
        sitemaps: parsed.sitemaps.length,
        locations: parsed.urls,
      });
      emit({
        type: 'sitemap',
        url: sitemapUrl,
        status: parsed.type,
        urls: parsed.urls.length,
        sitemaps: parsed.sitemaps.length,
      });
      if (parsed.type === 'sitemapindex') {
        candidates.push(...parsed.sitemaps);
        continue;
      }
      for (const loc of parsed.urls) {
        const normalized = normalizeUrl(loc, sitemapUrl, context.config);
        if (normalized === undefined) {
          continue;
        }
        if (!isInternal(normalized)) {
          coverage.outOfScopeSkipped += 1;
          continue;
        }
        enqueue({ url: normalized, depth: 1, referrer: sitemapUrl, discovery: 'sitemap' });
      }
    } catch (error) {
      reports.push({
        url: sitemapUrl,
        type: 'error',
        urls: 0,
        sitemaps: 0,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
