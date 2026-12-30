import type { AuditCategory, AuditReport, Finding, FindingEvidence, RuleExecutionResult, Severity } from '@yoginetwork/contracts';
import { isManualReview } from './classify.js';

/** The three severity bands the popup shows. Critical folds into High, info into Low. */
export type Tier = 'high' | 'medium' | 'low';
export const TIERS: readonly Tier[] = ['high', 'medium', 'low'];
export const TIER_LABELS: Readonly<Record<Tier, string>> = { high: 'High', medium: 'Medium', low: 'Low' };
export const TIER_SHORT: Readonly<Record<Tier, string>> = { high: 'High', medium: 'Med', low: 'Low' };

export function tierOf(severity: Severity): Tier {
  if (severity === 'critical' || severity === 'high') return 'high';
  if (severity === 'medium') return 'medium';
  return 'low';
}
const TIER_RANK: Readonly<Record<Tier, number>> = { high: 0, medium: 1, low: 2 };

/** Category chips in the results view. */
export type Chip = 'all' | 'local' | 'seo' | 'schema' | 'perf' | 'a11y' | 'tracking';
export const CHIPS: readonly { id: Chip; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'local', label: 'Local SEO' }, { id: 'seo', label: 'SEO' },
  { id: 'schema', label: 'Schema' }, { id: 'perf', label: 'Perf' }, { id: 'a11y', label: 'A11y' },
  { id: 'tracking', label: 'Tracking' },
];
export function chipOf(category: AuditCategory): Exclude<Chip, 'all'> {
  switch (category) {
    case 'local-seo': return 'local';
    case 'structured-data': return 'schema';
    case 'performance': return 'perf';
    case 'accessibility': return 'a11y';
    case 'analytics': return 'tracking';
    default: return 'seo'; // technical-seo and conversion
  }
}

/** Severity filter under the chips; combines with the category chip. */
export type TierFilter = 'all' | Tier;
export const TIER_FILTERS: readonly { id: TierFilter; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'high', label: 'High' }, { id: 'medium', label: 'Med' }, { id: 'low', label: 'Low' },
];

export function filterGroups(groups: readonly IssueGroup[], chip: Chip, tier: TierFilter): IssueGroup[] {
  return groups.filter((group) => (chip === 'all' || group.chip === chip) && (tier === 'all' || group.tier === tier));
}

/** Affected items across groups: the sum of group counts. */
export function affectedTotal(groups: readonly IssueGroup[]): number {
  return groups.reduce((total, group) => total + group.count, 0);
}

/** Rules shown as one row together. */
const MERGED: Readonly<Record<string, string>> = {
  'performance.poor-lcp': 'load-metrics',
  'performance.slow-fcp': 'load-metrics',
  'performance.slow-server-response': 'load-metrics',
  'tracking.duplicate-ga4': 'duplicate-tracking',
  'tracking.duplicate-gtm': 'duplicate-tracking',
};
const TITLES: Readonly<Record<string, string>> = {
  'technical-seo.missing-image-alt': 'Images missing alt text',
  'load-metrics': 'Load metrics over limit',
  'schema.missing-required-property': 'Required schema fields missing',
  'schema.missing-recommended-property': 'Recommended schema fields missing',
  'performance.slow-third-party': 'Slow third-party resources',
  'duplicate-tracking': 'Duplicate tracking tags',
  'performance.excessive-css': 'CSS size over limit',
  'performance.missing-caching': 'Files without Cache-Control',
  'accessibility.insufficient-contrast': 'Elements to check for contrast',
  'accessibility.missing-landmark-structure': 'No main landmark',
};

export interface IssueGroup {
  key: string;
  title: string;
  tier: Tier;
  chip: Exclude<Chip, 'all'>;
  ruleIds: string[];
  findings: Finding[];
  /** Unique affected items, de-duplicated across findings. */
  count: number;
  /** "confirmed" only when every finding is a confirmed, non-manual-review defect. */
  status: 'confirmed' | 'review';
}

export function evidenceValue(finding: Finding, label: string): string | undefined {
  return finding.evidence.find((item) => item.label === label)?.value;
}

const MAX_REVIEW_ITEMS = 10_000;

/**
 * The items a finding affects, used to count each item once across a group:
 * unique image URLs, unique resources, each missing property per schema item, the reported
 * number of elements needing review (axe "incomplete"), otherwise unique selectors.
 */
export function affectedItems(finding: Finding): string[] {
  const image = evidenceValue(finding, 'Image source');
  if (image !== undefined) return [`img:${image}`];
  const resource = evidenceValue(finding, 'Resource');
  if (resource !== undefined) return [`res:${resource}`];
  // Required: one finding per property per schema item, so the finding id is the item.
  if (evidenceValue(finding, 'Required property') !== undefined) return [`schema:${finding.id}`];
  const optional = evidenceValue(finding, 'Missing optional properties');
  if (optional !== undefined) {
    const properties = optional.split(',').map((item) => item.trim()).filter(Boolean);
    return (properties.length > 0 ? properties : ['?']).map((property) => `schema:${finding.id}:${property}`);
  }
  const review = Number(evidenceValue(finding, 'Elements needing review'));
  if (Number.isInteger(review) && review > 0) {
    return Array.from({ length: Math.min(review, MAX_REVIEW_ITEMS) }, (_, index) => `review:${finding.id}:${index}`);
  }
  if (MERGED[finding.ruleId] === 'load-metrics') return [`metric:${finding.ruleId}`];
  const selectors = [...new Set(finding.evidence.map((item) => item.selector).filter((value): value is string => Boolean(value)))];
  return selectors.length > 0 ? selectors.map((selector) => `sel:${selector}`) : [`id:${finding.id}`];
}

function piiTitle(findings: readonly Finding[]): string {
  const emails = findings.some((finding) => Number(evidenceValue(finding, 'Email-like values') ?? 0) > 0);
  return emails ? 'Personal data sent to tracking' : 'Phone number sent to tracking';
}

/** Groups findings by rule (with a few merged rules), sorted High → Low, then by count. */
export function buildIssueGroups(findings: readonly Finding[]): IssueGroup[] {
  const groups = new Map<string, { group: IssueGroup; items: Set<string> }>();
  for (const finding of findings) {
    // A value only seen in script source is a separate, lower-severity group from data actually sent.
    const scriptPii = finding.ruleId === 'tracking.potential-pii' && finding.metadata?.['piiSource'] === 'script';
    const key = scriptPii ? 'tracking.pii-in-script' : MERGED[finding.ruleId] ?? finding.ruleId;
    let entry = groups.get(key);
    if (entry === undefined) {
      entry = {
        group: { key, title: TITLES[key] ?? finding.title, tier: tierOf(finding.severity), chip: chipOf(finding.category), ruleIds: [], findings: [], count: 0, status: 'confirmed' },
        items: new Set(),
      };
      groups.set(key, entry);
    }
    const { group, items } = entry;
    group.findings.push(finding);
    if (!group.ruleIds.includes(finding.ruleId)) group.ruleIds.push(finding.ruleId);
    if (TIER_RANK[tierOf(finding.severity)] < TIER_RANK[group.tier]) group.tier = tierOf(finding.severity);
    if (finding.classification !== 'confirmed' || isManualReview(finding)) group.status = 'review';
    for (const item of affectedItems(finding)) items.add(item);
  }
  const result = [...groups.values()].map(({ group, items }) => {
    group.count = items.size;
    if (group.key === 'tracking.potential-pii') group.title = piiTitle(group.findings);
    return group;
  });
  return result.sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.count - a.count || a.title.localeCompare(b.title));
}

export function tierCounts(groups: readonly IssueGroup[]): Record<Tier, number> {
  const counts: Record<Tier, number> = { high: 0, medium: 0, low: 0 };
  for (const group of groups) counts[group.tier] += 1;
  return counts;
}

// ---------- Expanded-row details ----------

export interface ImageTile { src: string; filename: string; count: number; }

/** Image tiles for a group whose every finding carries an "Image source", else null. */
export function imageTiles(group: IssueGroup): ImageTile[] | null {
  const sources = group.findings.map((finding) => evidenceValue(finding, 'Image source'));
  if (sources.length === 0 || sources.some((src) => src === undefined)) return null;
  const counts = new Map<string, number>();
  for (const src of sources as string[]) counts.set(src, (counts.get(src) ?? 0) + 1);
  return [...counts.entries()].map(([src, count]) => ({ src, filename: filenameOf(src), count }));
}

export function filenameOf(url: string): string {
  try {
    const path = new URL(url).pathname.split('/').filter(Boolean).pop();
    return path ? decodeURIComponent(path) : new URL(url).hostname;
  } catch {
    return url.split('/').filter(Boolean).pop() ?? url;
  }
}

function hostOf(url: string): string {
  try { return new URL(url).hostname; } catch { return url; }
}

function shortUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const tail = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
    return tail ? `${parsed.hostname}/…/${tail}` : parsed.hostname;
  } catch {
    return url;
  }
}

/** Reads "1,234 ms", "1.2 s" or "980ms" into milliseconds; NaN when unreadable. */
export function parseDurationMs(value: string | undefined): number {
  const match = value?.replace(/,/g, '').match(/([\d.]+)\s*(ms|s)\b/i);
  if (!match) return Number.NaN;
  const amount = Number(match[1]);
  return match[2]!.toLowerCase() === 's' ? amount * 1000 : amount;
}

export interface DetailRow { key: string; value: string; limit?: string; fail?: boolean; }

const NON_PRIMARY_METRICS = new Set(['Configured threshold', 'Data type', 'HTTP status', 'Property count', 'Email-like values', 'Phone-like values']);
const SKIP_LABELS = new Set(['Page', 'Note', 'Validation profile', 'Data type', 'Configured threshold']);
const MAX_ROWS = 12;

function primaryMetric(finding: Finding): FindingEvidence | undefined {
  return finding.evidence.find((item) => item.type === 'metric' && item.label !== undefined && !NON_PRIMARY_METRICS.has(item.label));
}

function capRows(rows: DetailRow[]): DetailRow[] {
  if (rows.length <= MAX_ROWS) return rows;
  return [...rows.slice(0, MAX_ROWS - 1), { key: `+${rows.length - (MAX_ROWS - 1)} more`, value: '' }];
}

/** Compact key/value rows for a non-image group. */
export function detailRows(group: IssueGroup): DetailRow[] {
  const { key, findings } = group;
  if (key === 'performance.slow-third-party') {
    const slowest = new Map<string, { label: string; ms: number; value: string }>();
    for (const finding of findings) {
      const resource = evidenceValue(finding, 'Resource') ?? finding.location ?? finding.id;
      const value = evidenceValue(finding, 'Duration') ?? '';
      const ms = parseDurationMs(value);
      const existing = slowest.get(resource);
      if (existing === undefined || ms > existing.ms) slowest.set(resource, { label: shortUrl(resource), ms, value });
    }
    return capRows([...slowest.values()].sort((a, b) => (b.ms || 0) - (a.ms || 0)).map((row) => ({ key: row.label, value: row.value, fail: true })));
  }
  if (key === 'performance.missing-caching') {
    const hosts = new Map<string, Set<string>>();
    for (const finding of findings) {
      const resource = evidenceValue(finding, 'Resource') ?? finding.id;
      const host = hostOf(resource);
      hosts.set(host, (hosts.get(host) ?? new Set()).add(resource));
    }
    return capRows([...hosts.entries()].sort((a, b) => b[1].size - a[1].size).map(([host, files]) => ({ key: host, value: `${files.size} ${files.size === 1 ? 'file' : 'files'}` })));
  }
  if (key === 'schema.missing-required-property') {
    const counts = new Map<string, number>();
    for (const finding of findings) {
      const id = `${evidenceValue(finding, '@type') ?? 'Entity'}\u0000${evidenceValue(finding, 'Required property') ?? '?'}`;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return capRows([...counts.entries()].map(([id, count]) => {
      const [type, property] = id.split('\u0000') as [string, string];
      return { key: type, value: count > 1 ? `${property} ×${count}` : property, fail: true };
    }));
  }
  if (key === 'schema.missing-recommended-property') {
    return capRows(findings.map((finding) => ({ key: evidenceValue(finding, '@type') ?? 'Entity', value: evidenceValue(finding, 'Missing optional properties') ?? '' })));
  }
  const metrics = findings.map((finding) => ({ finding, metric: primaryMetric(finding) }));
  if (metrics.every((entry) => entry.metric !== undefined)) {
    return capRows(metrics.map(({ finding, metric }) => {
      const limit = evidenceValue(finding, 'Configured threshold');
      const row: DetailRow = { key: metric!.label!, value: metric!.value ?? '', fail: true };
      if (limit !== undefined) row.limit = limit;
      return row;
    }));
  }
  // Generic: one row per distinct item, with repeats shown as ×N.
  const rows = new Map<string, { row: DetailRow; count: number }>();
  for (const finding of findings) {
    const selector = finding.evidence.find((item) => item.selector)?.selector;
    const evidence = finding.evidence.find((item) => item.label !== undefined && !SKIP_LABELS.has(item.label) && item.value);
    const rowKey = selector ?? evidence?.label ?? finding.title;
    const value = selector ? (evidence?.value ?? '') : (evidence?.value ?? '');
    const id = `${rowKey}\u0000${value}`;
    const existing = rows.get(id);
    if (existing) existing.count += 1;
    else rows.set(id, { row: { key: rowKey, value }, count: 1 });
  }
  return capRows([...rows.values()].map(({ row, count }) => (count > 1 ? { ...row, value: row.value ? `${row.value} ×${count}` : `×${count}` } : row)));
}

/** The group's fix text, without the standard "Manual fix only…" sentence. */
export function fixText(group: IssueGroup): string {
  const recommendation = group.findings.find((finding) => finding.recommendation)?.recommendation ?? '';
  return recommendation.replace(/\s*Manual fix only:[^.]*\.?/g, '').trim();
}

/** Elements to outline on the page: CSS selectors and image sources. */
export function highlightTargets(group: IssueGroup): { selectors: string[]; imageSources: string[] } {
  const selectors = new Set<string>();
  const imageSources = new Set<string>();
  for (const finding of group.findings) {
    for (const item of finding.evidence) {
      if (item.selector) selectors.add(item.selector);
      // axe-core findings carry the selector as a labelled value.
      if ((item.label === 'Element selector' || item.label === 'First element selector') && item.value) selectors.add(item.value);
      if (item.label === 'Image source' && item.value) imageSources.add(item.value);
    }
  }
  return { selectors: [...selectors].slice(0, 50), imageSources: [...imageSources].slice(0, 50) };
}

// ---------- Passed checks ----------

export type PassedSectionId = 'local' | 'seo' | 'schema' | 'perf' | 'a11y' | 'tracking';
export const PASSED_SECTIONS: readonly { id: PassedSectionId; label: string }[] = [
  { id: 'local', label: 'Local SEO' }, { id: 'seo', label: 'SEO' }, { id: 'schema', label: 'Schema' },
  { id: 'perf', label: 'Performance' }, { id: 'a11y', label: 'Accessibility' }, { id: 'tracking', label: 'Tracking' },
];

export interface PassedCheck { ruleId: string; title: string; detail: string; section: PassedSectionId; }

/** Rules from the registry that ran and produced no findings, in section order. */
export function passedChecks(report: AuditReport): PassedCheck[] {
  const order = new Map(PASSED_SECTIONS.map((section, index) => [section.id, index]));
  const withFindings = new Set(report.findings.map((finding) => finding.ruleId));
  return report.results
    .filter((result: RuleExecutionResult) => !result.skipped && result.status !== 'error' && result.findings.length === 0 && !withFindings.has(result.ruleId))
    .map((result) => ({ ruleId: result.ruleId, title: result.ruleTitle, detail: 'No findings', section: chipOf(result.category) as PassedSectionId }))
    .sort((a, b) => (order.get(a.section) ?? 0) - (order.get(b.section) ?? 0));
}

/** Passed checks grouped by section, skipping empty sections. `limit` caps the total shown. */
export function groupPassed(checks: readonly PassedCheck[], limit = Infinity): { id: PassedSectionId; label: string; checks: PassedCheck[] }[] {
  const shown = checks.slice(0, limit);
  return PASSED_SECTIONS
    .map((section) => ({ ...section, checks: shown.filter((check) => check.section === section.id) }))
    .filter((section) => section.checks.length > 0);
}

/** True when a chip's category had rules run and none of them reported a finding. */
export function chipIsClean(report: AuditReport, chip: Exclude<Chip, 'all'>): boolean {
  const ran = report.results.some((result) => !result.skipped && result.status !== 'error' && chipOf(result.category) === chip);
  return ran && !report.findings.some((finding) => chipOf(finding.category) === chip);
}

/** Rules executed minus rules that had findings. */
export function passedCount(report: AuditReport): number {
  const withFindings = new Set(report.findings.map((finding) => finding.ruleId)).size;
  return Math.max(0, report.summary.rulesExecuted - withFindings);
}
