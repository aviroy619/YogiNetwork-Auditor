import type { AuditCategory, Finding, SavedAudit, Severity } from './types.js';

export type Level = 'high' | 'medium' | 'low';
export const LEVEL_LABEL: Readonly<Record<Level, string>> = { high: 'High', medium: 'Medium', low: 'Low' };
const LEVEL_RANK: Readonly<Record<Level, number>> = { high: 0, medium: 1, low: 2 };

export function levelOf(severity: Severity): Level {
  if (severity === 'critical' || severity === 'high') return 'high';
  return severity === 'medium' ? 'medium' : 'low';
}

export interface IssueItem {
  /** What is affected: an image, a file, an element, or null when it is the page itself. */
  label: string | null;
  page: string | null;
  finding: Finding;
}

export interface Issue {
  key: string;
  title: string;
  ruleId: string;
  category: AuditCategory;
  level: Level;
  needsReview: boolean;
  fix: string;
  items: IssueItem[];
  pages: string[];
  /** Pages the engine counted but did not name. */
  unlisted: number;
}

function evidence(finding: Finding, label: string): string | undefined {
  return finding.evidence.find((item) => item.label === label)?.value;
}

/** Local rules are filed under other areas in the engine, but people look for them under Local SEO. */
export function categoryOf(finding: Pick<Finding, 'ruleId' | 'category'>): AuditCategory {
  return finding.ruleId.startsWith('local-seo.') ? 'local-seo' : finding.category;
}

export function pageOf(finding: Finding, pages: ReadonlySet<string>): string | null {
  for (const candidate of [evidence(finding, 'Page'), finding.location]) {
    if (candidate !== undefined && pages.has(candidate)) return candidate;
  }
  return null;
}

/** Findings such as a duplicate title name every page they cover. */
function pagesOf(finding: Finding, known: ReadonlySet<string>): (string | null)[] {
  const listed = (evidence(finding, 'Pages') ?? '').split(', ').filter((url) => known.has(url));
  return listed.length > 0 ? listed : [pageOf(finding, known)];
}

function itemLabel(finding: Finding): string | null {
  for (const label of ['Image source', 'Resource', 'Required property', 'href', 'Field name']) {
    const value = evidence(finding, label);
    if (value !== undefined) return value;
  }
  return finding.evidence.find((item) => item.selector !== undefined)?.selector ?? null;
}

export function fixText(finding: Finding): string {
  return (finding.recommendation ?? '')
    .replace(/\s*Collector checks are advisory; verify manually before editing\.?/gi, '')
    .replace(/\s*Manual (?:fix|change) only: this auditor never modifies the website\.?/gi, '')
    .trim();
}

export function buildIssues(audit: Pick<SavedAudit, 'findings' | 'pages'>): Issue[] {
  const known = new Set(audit.pages.map((page) => page.url));
  const issues = new Map<string, Issue>();
  for (const finding of audit.findings) {
    const key = `${finding.ruleId}|${finding.title}`;
    const level = levelOf(finding.severity);
    let issue = issues.get(key);
    if (issue === undefined) {
      issue = {
        key,
        title: finding.title,
        ruleId: finding.ruleId,
        category: categoryOf(finding),
        level,
        needsReview: false,
        fix: fixText(finding),
        items: [],
        pages: [],
        unlisted: 0,
      };
      issues.set(key, issue);
    }
    if (LEVEL_RANK[level] < LEVEL_RANK[issue.level]) issue.level = level;
    if (finding.classification !== 'confirmed') issue.needsReview = true;
    const listed = pagesOf(finding, known);
    const total = Number(finding.evidence.find((item) => item.label?.startsWith('Pages sharing'))?.value ?? 0);
    issue.unlisted += Math.max(0, total - listed.length);
    for (const page of listed) {
      issue.items.push({ label: itemLabel(finding), page, finding });
      if (page !== null && !issue.pages.includes(page)) issue.pages.push(page);
    }
  }
  return [...issues.values()].sort((a, b) =>
    LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || b.items.length - a.items.length || a.title.localeCompare(b.title));
}

export function countLevels(issues: readonly Issue[]): Record<Level, number> {
  const counts: Record<Level, number> = { high: 0, medium: 0, low: 0 };
  for (const issue of issues) counts[issue.level] += 1;
  return counts;
}

/** The most serious level found on each page. */
export function pageLevels(issues: readonly Issue[]): Map<string, { level: Level; issues: number }> {
  const result = new Map<string, { level: Level; issues: number }>();
  for (const issue of issues) {
    for (const page of issue.pages) {
      const current = result.get(page);
      if (current === undefined) {
        result.set(page, { level: issue.level, issues: 1 });
      } else {
        current.issues += 1;
        if (LEVEL_RANK[issue.level] < LEVEL_RANK[current.level]) current.level = issue.level;
      }
    }
  }
  return result;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString('en')} ${count === 1 ? one : many}`;
}

export function pathOf(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}
