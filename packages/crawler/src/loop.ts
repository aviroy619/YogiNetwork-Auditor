import type {
  CrawlConfig,
  CrawlCoverage,
  CrawlPage,
  CrawlProgressEvent,
  CrawlStatus,
} from './types.js';
import type { PageTask } from './fetch-utils.js';
import { skippedPage } from './report.js';

export interface CrawlLoopState {
  config: CrawlConfig;
  pages: CrawlPage[];
  queue: PageTask[];
  coverage: CrawlCoverage;
  emit: (event: CrawlProgressEvent) => void;
  enqueue: (task: PageTask) => boolean;
  processTask: (task: PageTask) => Promise<CrawlPage>;
}

export interface CrawlLoopResult {
  status: CrawlStatus;
  reasons: string[];
}

/** BFS loop with bounded batches, counters and link scheduling. */
export async function runCrawlLoop(state: CrawlLoopState): Promise<CrawlLoopResult> {
  const { config, pages, queue, coverage, emit, enqueue, processTask } = state;
  const reasons: string[] = [];
  let status: CrawlStatus = 'completed';

  while (queue.length > 0) {
    if (config.signal?.aborted) {
      status = 'cancelled';
      reasons.push('cancelled');
      break;
    }
    if (pages.length >= config.maxPages) {
      coverage.maxPagesReached = true;
      reasons.push('max-pages');
      status = 'partial';
      break;
    }
    if (config.prioritize !== undefined && queue.length > 1) {
      const prioritized = queue
        .map((task, index) => ({ task, index, score: config.prioritize?.(task.url) ?? 0 }))
        .sort((left, right) => {
          if (left.task.discovery === 'start') return -1;
          if (right.task.discovery === 'start') return 1;
          return left.score - right.score || left.index - right.index;
        })
        .map((entry) => entry.task);
      queue.splice(0, queue.length, ...prioritized);
    }
    const batchSize = Math.max(1, Math.min(config.concurrency, config.maxPages - pages.length));
    const batch = queue.splice(0, batchSize);
    const results = await Promise.all(batch.map(async (task) => {
      if (config.signal?.aborted) {
        return skippedPage(task, 'cancelled');
      }
      return processTask(task);
    }));

    for (let index = 0; index < results.length; index += 1) {
      const page = results[index];
      const task = batch[index];
      if (page === undefined || task === undefined) {
        continue;
      }
      pages.push(page);
      switch (page.status) {
        case 'ok':
        case 'redirected':
          coverage.crawled += 1;
          break;
        case 'blocked':
          coverage.blocked += 1;
          break;
        case 'timeout':
          coverage.timedOut += 1;
          break;
        case 'error':
          coverage.failed += 1;
          break;
        case 'skipped':
          if (page.error === 'robots-disallowed') {
            coverage.robotsBlocked += 1;
          } else {
            coverage.skipped += 1;
          }
          break;
      }

      if (config.mode === 'site' && page.html !== null
        && (page.status === 'ok' || page.status === 'redirected')) {
        if (task.depth >= config.maxDepth) {
          if (page.links.internal.length > 0) {
            coverage.maxDepthReached = true;
          }
        } else {
          for (const link of page.links.internal) {
            enqueue({
              url: link.url,
              depth: task.depth + 1,
              referrer: page.finalUrl,
              discovery: 'link',
            });
          }
        }
      }
      emit({
        type: 'page',
        page,
        crawled: coverage.crawled,
        discovered: coverage.discovered,
        queued: queue.length,
      });
    }

    if (config.signal?.aborted) {
      status = 'cancelled';
      reasons.push('cancelled');
      break;
    }
  }

  if (status === 'completed' && coverage.maxPagesReached) {
    status = 'partial';
    if (!reasons.includes('max-pages')) {
      reasons.push('max-pages');
    }
  }
  if (status === 'completed') {
    reasons.push('queue-exhausted');
  }
  return { status, reasons };
}
