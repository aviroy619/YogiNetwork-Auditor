export type Strategy = 'mobile' | 'desktop';
export type Category = 'performance' | 'accessibility' | 'seo' | 'best-practices';
export const CATEGORIES: Category[] = ['performance', 'accessibility', 'seo', 'best-practices'];
export interface PsiFinding { id: string; title: string; description: string; score: number | null; displayValue: string | null; category: Category[]; savingsMs: number | null; }
export interface PsiResult { url: string; strategy: Strategy; fetchedAt: string; scores: Record<Category, number | null>; metrics: Record<string, number | null>; findings: PsiFinding[]; fieldInpMs: number | null; }
const record = (v: unknown): Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const number = (v: unknown): number | null => typeof v === 'number' && Number.isFinite(v) ? v : null;

/** Preserve only scores and diagnostics that Google returned. Null means unavailable. */
export function normalizePsi(raw: unknown, url: string, strategy: Strategy): PsiResult {
  const response = record(raw);
  const lhr = record(response['lighthouseResult']);
  if (Object.keys(lhr).length === 0 || lhr['runtimeError']) throw new Error('Google did not return a usable Lighthouse result.');
  const categories = record(lhr['categories']);
  const audits = record(lhr['audits']);
  const scores = Object.fromEntries(CATEGORIES.map((category) => [category, number(record(categories[category])['score']) === null ? null : Math.round(number(record(categories[category])['score'])! * 100)])) as Record<Category, number | null>;
  const metricIds: Record<string, string> = { lcpMs: 'largest-contentful-paint', cls: 'cumulative-layout-shift', fcpMs: 'first-contentful-paint', tbtMs: 'total-blocking-time', speedIndexMs: 'speed-index', ttfbMs: 'server-response-time' };
  const metrics = Object.fromEntries(Object.entries(metricIds).map(([key, id]) => [key, number(record(audits[id])['numericValue'])])) as Record<string, number | null>;
  const findings: PsiFinding[] = [];
  for (const [id, rawAudit] of Object.entries(audits)) {
    const audit = record(rawAudit); const details = record(audit['details']); const score = number(audit['score']);
    if (score === null || score >= 0.9 || audit['scoreDisplayMode'] === 'notApplicable' || audit['scoreDisplayMode'] === 'informative') continue;
    const category = CATEGORIES.filter((name) => Object.hasOwn(record(record(categories[name])['auditRefs']), id) || (Array.isArray(record(categories[name])['auditRefs']) && (record(categories[name])['auditRefs'] as unknown[]).some((ref) => record(ref)['id'] === id)));
    if (category.length === 0) continue;
    findings.push({ id, title: String(audit['title'] ?? id), description: String(audit['description'] ?? '').slice(0, 1200), score, displayValue: typeof audit['displayValue'] === 'string' ? audit['displayValue'] : null, category, savingsMs: number(details['overallSavingsMs']) });
  }
  const field = record(response['loadingExperience']); const fieldMetrics = record(field['metrics']);
  const inp = record(fieldMetrics['INTERACTION_TO_NEXT_PAINT']);
  return { url, strategy, fetchedAt: String(lhr['fetchTime'] ?? new Date().toISOString()), scores, metrics, findings, fieldInpMs: number(inp['percentile']) };
}
