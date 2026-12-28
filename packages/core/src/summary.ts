import type { AuditCategory, AuditSummary, Finding } from '@yoginetwork/contracts';
import { emptySeverityCounts } from './findings.js';

export interface SummaryInput {
  findings: readonly Finding[];
  rulesRegistered: number;
  rulesExecuted: number;
  rulesErrored: number;
  rulesSkipped: number;
}

/** Computes the aggregated counters of an audit report. */
export function summarize(input: SummaryInput): AuditSummary {
  const bySeverity = emptySeverityCounts();
  const byCategory: Partial<Record<AuditCategory, number>> = {};

  for (const finding of input.findings) {
    bySeverity[finding.severity] += 1;
    byCategory[finding.category] = (byCategory[finding.category] ?? 0) + 1;
  }

  return {
    totalFindings: input.findings.length,
    bySeverity,
    byCategory,
    rulesRegistered: input.rulesRegistered,
    rulesExecuted: input.rulesExecuted,
    rulesErrored: input.rulesErrored,
    rulesSkipped: input.rulesSkipped,
  };
}
