import type { CrawlReport } from '@yoginetwork/crawler';
import type { BrowserAuditTarget } from './types.js';

export interface TargetSelectionOptions {
  /** Hard cap, default 5. */
  maxPages?: number;
  /** Caller-selected URLs that always win. */
  includeUrls?: readonly string[];
}

function normalized(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

function priority(url: string): number {
  const path = (() => {
    try {
      return new URL(url).pathname.toLowerCase();
    } catch {
      return '';
    }
  })();
  if (/contact|kontakt|contacto/.test(path)) return 0;
  if (/pricing|plans|tarif/.test(path)) return 1;
  if (/services|products|shop/.test(path)) return 2;
  if (/about/.test(path)) return 3;
  return 4;
}

/**
 * Selects a small, explicit set of pages for deep browser audits.
 * The browser collector never renders every crawled page automatically.
 */
export function selectBrowserAuditTargets(
  report: CrawlReport,
  options: TargetSelectionOptions = {},
): BrowserAuditTarget[] {
  const maxPages = Math.max(1, Math.min(options.maxPages ?? 5, 50));
  const candidates: BrowserAuditTarget[] = [];
  const seen = new Set<string>();

  const push = (url: string): void => {
    const key = normalized(url);
    if (seen.has(key) || candidates.length >= maxPages) {
      return;
    }
    seen.add(key);
    candidates.push({ url });
  };

  for (const url of options.includeUrls ?? []) {
    push(url);
  }
  push(report.startUrl);

  const crawled = report.pages
    .filter((page) => page.status === 'ok' || page.status === 'redirected')
    .map((page) => page.finalUrl || page.url);
  crawled.sort((a, b) => priority(a) - priority(b) || a.localeCompare(b));
  for (const url of crawled) {
    push(url);
  }
  return candidates;
}
