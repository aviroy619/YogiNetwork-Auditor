import type { Finding, Severity } from '@yoginetwork/contracts';
import { isManualReview } from './classify.js';

export interface FindingGroup {
  ruleId: string;
  title: string;
  severity: Severity;
  findings: Finding[];
  affectedElements: number;
}

/** Keep repeated element findings together without losing their individual evidence. */
export function groupFindings(findings: readonly Finding[]): FindingGroup[] {
  const groups = new Map<string, FindingGroup>();
  for (const finding of findings) {
    const key = `${finding.ruleId}:${finding.severity}:${finding.classification}:${isManualReview(finding)}`;
    let group = groups.get(key);
    if (group === undefined) {
      group = { ruleId: finding.ruleId, title: finding.title, severity: finding.severity, findings: [], affectedElements: 0 };
      groups.set(key, group);
    }
    group.findings.push(finding);
    group.affectedElements += Math.max(1, new Set(finding.evidence.map((item) => item.selector).filter(Boolean)).size);
  }
  return [...groups.values()];
}

export function severityTotals(findings: readonly Finding[]): Record<Severity, number> {
  const totals: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const finding of findings) {
    if (!isManualReview(finding) && finding.classification === 'confirmed') totals[finding.severity] += 1;
  }
  return totals;
}
