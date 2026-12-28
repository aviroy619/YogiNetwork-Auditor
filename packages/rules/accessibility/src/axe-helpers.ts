import type { FindingEvidence, Severity } from '@yoginetwork/contracts';
import type { AxeImpact, AxeResultEvidence } from './types.js';
import {
  attributeEvidence,
  referenceEvidence,
  textEvidence,
} from './evidence.js';

export interface AxeRuleSpec {
  id: string;
  title: string;
  description: string;
  /** Original axe-core rule ids mapped into this finding group. */
  axeRuleIds: readonly string[];
  /** WCAG success criteria, e.g. "1.4.3". */
  wcag: readonly string[];
  recommendation: string;
  tags: string[];
  /** Existing rules in other packages that may cover the same topic. */
  overlapsWith?: readonly string[];
}

export function impactSeverity(impact: AxeImpact | null | undefined): Severity {
  switch (impact) {
    case 'critical':
      return 'high';
    case 'serious':
      return 'medium';
    default:
      return 'low';
  }
}

export function formatWcagReference(criterion: string): string {
  return `WCAG ${criterion}`;
}

export function isBestPractice(result: AxeResultEvidence): boolean {
  return (result.tags ?? []).some((tag) => tag === 'best-practice');
}

export function axeResultEvidence(
  result: AxeResultEvidence,
  wcag: readonly string[],
): FindingEvidence[] {
  return [
    textEvidence('Detection source', 'axe-core (normalized results)'),
    attributeEvidence('axe rule id', result.id),
    ...(result.impact !== undefined && result.impact !== null
      ? [textEvidence('axe impact', result.impact)]
      : []),
    ...wcag.map((criterion) => referenceEvidence('WCAG reference', formatWcagReference(criterion))),
    ...(result.tags !== undefined && result.tags !== null && result.tags.length > 0
      ? [textEvidence('axe tags', result.tags.join(', '))]
      : []),
    ...(result.helpUrl !== undefined && result.helpUrl !== null
      ? [referenceEvidence('axe help', result.helpUrl)]
      : []),
  ];
}
