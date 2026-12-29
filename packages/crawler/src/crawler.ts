import type {
  CrawlConfig,
  CrawlPage,
  CrawlProgressEvent,
  CrawlReport,
  CrawlStatus,
  CrawlerOptions,
  DnsLookup,
  HttpTransport,
  RobotsReport,
  SitemapReport,
} from './types.js';
import { hasDateSegments, normalizeUrl, resolveCrawlConfig, urlKey } from './url.js';
import { isPathAllowed, type ParsedRobots } from './robots.js';
import { HostRateLimiter } from './rate-limit.js';
import { checkDestination } from './safety.js';
import { createNodeTransport, nodeDnsLookup } from './transport-node.js';
import type { FetchContext, PageTask } from './fetch-utils.js';
import { fetchPage } from './page-fetch.js';
import { discoverSitemaps, loadRobots } from './discovery.js';
import { runCrawlLoop } from './loop.js';
import { emptyCoverage, skippedPage } from './report.js';

/** Read-only HTTP crawler with robots.txt, sitemaps, SSRF protection and limits. */
export class Crawler {
  private readonly transport: HttpTransport;
  private readonly lookup: DnsLookup;
  private readonly now: () => Date;

  constructor(options: CrawlerOptions = {}) {
    this.transport = options.transport ?? createNodeTransport();
    this.lookup = options.dnsLookup ?? nodeDnsLookup;
    this.now = options.now ?? (() => new Date());
  }

  async crawl(startUrl: string, overrides: Partial<CrawlConfig> = {}): Promise<CrawlReport> {
    const config = resolveCrawlConfig(overrides);
    const started = this.now();
    const pages: CrawlPage[] = [];
    const sitemapReports: SitemapReport[] = [];
    const completionReasons: string[] = [];
    const coverage = emptyCoverage();
    const emit = (event: CrawlProgressEvent): void => {
      try {
        config.onProgress?.(event);
      } catch {
        void 0;
      }
    };

    const start = normalizeUrl(startUrl, undefined, config);
    if (start === undefined) {
      throw new Error('Crawler requires an absolute HTTP(S) start URL.');
    }
    const startParsed = new URL(start);
    const startOrigin = startParsed.origin;
    const isInternal = (candidate: string): boolean => {
      try {
        const hostname = new URL(candidate).hostname.toLowerCase();
        return hostname === startParsed.hostname.toLowerCase()
          || config.allowedHosts.some((host) => host.trim().toLowerCase() === hostname);
      } catch {
        return false;
      }
    };

    emit({ type: 'start', url: start });

    const limiter = new HostRateLimiter(config.minHostDelayMs);
    const context: FetchContext = {
      transport: this.transport,
      lookup: this.lookup,
      config,
      limiter,
      isInternal,
    };

    let robotsReport: RobotsReport | null = null;
    let robotsFile: ParsedRobots | null = null;

    const finish = (status: CrawlStatus): CrawlReport => {
      const finished = this.now();
      emit({ type: 'complete', status, completionReasons });
      return {
        startUrl: start,
        startOrigin,
        mode: config.mode,
        status,
        completionReasons,
        pages,
        robots: robotsReport,
        sitemaps: sitemapReports,
        coverage,
        startedAt: started.toISOString(),
        finishedAt: finished.toISOString(),
        durationMs: Math.max(0, finished.getTime() - started.getTime()),
      };
    };

    if (!config.allowPrivateAddresses) {
      const check = await checkDestination(start, this.lookup);
      if (check.blocked) {
        pages.push({
          ...skippedPage(
            { url: start, depth: 0, referrer: null, discovery: 'start' },
            `destination-blocked:${check.reason ?? 'private-address'}`,
          ),
          status: 'blocked',
        });
        coverage.discovered = 1;
        coverage.blocked = 1;
        completionReasons.push('start-url-blocked');
        return finish('failed');
      }
    }

    if (config.respectRobotsTxt) {
      const loaded = await loadRobots(context, startOrigin);
      robotsFile = loaded.file;
      robotsReport = loaded.report;
      emit({ type: 'robots', url: robotsReport.url, fetched: robotsReport.fetched });
    }

    const queue: PageTask[] = [];
    const visited = new Set<string>();
    const pathVariants = new Map<string, number>();
    let dateSegmentUrls = 0;

    const enqueue = (task: PageTask): boolean => {
      if (task.discovery !== 'start' && config.shouldEnqueue !== undefined && !config.shouldEnqueue(task.url)) {
        coverage.skipped += 1;
        return false;
      }
      const key = urlKey(task.url);
      if (visited.has(key)) {
        coverage.skipped += 1;
        return false;
      }
      const path = new URL(task.url).pathname;
      const variants = (pathVariants.get(path) ?? 0) + 1;
      pathVariants.set(path, variants);
      if (variants > config.maxQueryVariantsPerPath) {
        coverage.skipped += 1;
        coverage.queryTrapSkipped += 1;
        return false;
      }
      if (hasDateSegments(task.url)) {
        dateSegmentUrls += 1;
        if (dateSegmentUrls > config.maxDateSegmentsUrls) {
          coverage.skipped += 1;
          coverage.calendarTrapSkipped += 1;
          return false;
        }
      }
      visited.add(key);
      queue.push(task);
      coverage.discovered += 1;
      return true;
    };

    enqueue({ url: start, depth: 0, referrer: null, discovery: 'start' });

    if (config.mode === 'site' && config.useSitemaps) {
      await discoverSitemaps({
        context,
        startOrigin,
        robotsFile,
        isInternal,
        enqueue,
        coverage,
        reports: sitemapReports,
        emit,
      });
    }

    const processTask = async (task: PageTask): Promise<CrawlPage> => {
      const parsed = new URL(task.url);
      if (robotsFile !== null
        && !isPathAllowed(robotsFile, `${parsed.pathname}${parsed.search}`, config.userAgent)) {
        return skippedPage(task, 'robots-disallowed');
      }
      return fetchPage(context, task);
    };

    const result = await runCrawlLoop({
      config,
      pages,
      queue,
      coverage,
      emit,
      enqueue,
      processTask,
    });
    completionReasons.push(...result.reasons);
    return finish(result.status);
  }
}
