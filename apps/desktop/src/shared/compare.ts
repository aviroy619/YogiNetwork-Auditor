import { pageOf } from './issues.js';
import type { Comparison, SavedAudit } from './types.js';

/** Two audits can be compared only when they checked the same things in the same way. */
export function isComparable(a: SavedAudit, b: SavedAudit): boolean {
  return a.settings.url === b.settings.url
    && a.settings.scope === b.settings.scope
    && a.settings.browser === b.settings.browser
    && [...a.settings.categories].sort().join() === [...b.settings.categories].sort().join();
}

function occurrences(audit: SavedAudit, shared: ReadonlySet<string>): Set<string> {
  const known = new Set(audit.pages.map((page) => page.url));
  const result = new Set<string>();
  for (const finding of audit.findings) {
    const page = pageOf(finding, known);
    // An issue on a page that only one audit reached is neither fixed nor new.
    if (page !== null && !shared.has(page)) continue;
    result.add(`${finding.ruleId}|${finding.title}|${page ?? ''}`);
  }
  return result;
}

export function compareAudits(current: SavedAudit, previous: SavedAudit): Comparison {
  const reached = (audit: SavedAudit): string[] => audit.pages.filter((page) => page.ok).map((page) => page.url);
  const before = new Set(reached(previous));
  const shared = new Set(reached(current).filter((url) => before.has(url)));
  const now = occurrences(current, shared);
  const then = occurrences(previous, shared);
  return {
    previousId: previous.id,
    previousDate: previous.finishedAt,
    fixed: [...then].filter((key) => !now.has(key)).length,
    added: [...now].filter((key) => !then.has(key)).length,
  };
}
