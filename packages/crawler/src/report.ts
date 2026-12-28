import type { CrawlCoverage, CrawlPage, DiscoverySource } from './types.js';

export function emptyCoverage(): CrawlCoverage {
  return {
    discovered: 0,
    crawled: 0,
    failed: 0,
    blocked: 0,
    timedOut: 0,
    robotsBlocked: 0,
    skipped: 0,
    queryTrapSkipped: 0,
    calendarTrapSkipped: 0,
    outOfScopeSkipped: 0,
    maxPagesReached: false,
    maxDepthReached: false,
  };
}

export interface SkippedTaskInfo {
  url: string;
  depth: number;
  referrer: string | null;
  discovery: DiscoverySource;
}

export function skippedPage(info: SkippedTaskInfo, error: string): CrawlPage {
  return {
    url: info.url,
    requestedUrl: info.url,
    finalUrl: info.url,
    status: 'skipped',
    error,
    redirectChain: [],
    depth: info.depth,
    referrer: info.referrer,
    discovery: info.discovery,
    links: { internal: [], external: [] },
  };
}
