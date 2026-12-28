import {
  SEVERITY_ORDER,
  type AuditRule,
  type Finding,
  type FindingInput,
  type Severity,
} from '@yoginetwork/contracts';

/**
 * Builds a deterministic id for a finding.
 * Uses the optional `key` supplied by the rule, otherwise the 1-based position.
 */
export function buildFindingId(rule: Pick<AuditRule, 'id'>, input: FindingInput, index: number): string {
  const suffix = input.key !== undefined && input.key !== '' ? input.key : String(index + 1);
  return `${rule.id}:${suffix}`;
}

/** Normalizes a rule's raw finding into the standardized {@link Finding} shape. */
export function createFinding(rule: AuditRule, input: FindingInput, index: number): Finding {
  const finding: Finding = {
    id: buildFindingId(rule, input, index),
    ruleId: rule.id,
    category: rule.category,
    severity: input.severity ?? rule.defaultSeverity,
    confidence: input.confidence ?? 'high',
    classification: input.classification ?? 'confirmed',
    title: input.title,
    description: input.description,
    evidence: input.evidence ? [...input.evidence] : [],
  };

  if (input.recommendation !== undefined) {
    finding.recommendation = input.recommendation;
  }
  if (input.location !== undefined) {
    finding.location = input.location;
  }
  if (input.metadata !== undefined) {
    finding.metadata = { ...input.metadata };
  }

  return finding;
}

/** Normalizes all findings returned by a rule, rejecting invalid ids early. */
export function standardizeFindings(rule: AuditRule, inputs: readonly FindingInput[]): Finding[] {
  const findings = inputs.map((input, index) => createFinding(rule, input, index));
  const seen = new Set<string>();
  for (const finding of findings) {
    if (finding.id === rule.id || finding.id.endsWith(':')) {
      throw new Error(`Rule "${rule.id}" produced an empty finding id.`);
    }
    if (seen.has(finding.id)) {
      throw new Error(`Rule "${rule.id}" produced a duplicate finding id "${finding.id}".`);
    }
    seen.add(finding.id);
  }
  return findings;
}

/** Orders findings: severity first, then category, rule id and finding id. */
export function compareFindings(a: Finding, b: Finding): number {
  const severityDelta = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
  if (severityDelta !== 0) {
    return severityDelta;
  }
  const categoryDelta = a.category.localeCompare(b.category);
  if (categoryDelta !== 0) {
    return categoryDelta;
  }
  const ruleDelta = a.ruleId.localeCompare(b.ruleId);
  if (ruleDelta !== 0) {
    return ruleDelta;
  }
  return a.id.localeCompare(b.id);
}

/** Returns a new array sorted with {@link compareFindings}. */
export function sortFindings(findings: readonly Finding[]): Finding[] {
  return [...findings].sort(compareFindings);
}

export function emptySeverityCounts(): Record<Severity, number> {
  return { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
}
