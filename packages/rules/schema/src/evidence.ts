import type { FindingEvidence } from '@yoginetwork/contracts';

const MAX_VALUE_LENGTH = 160;

export function truncate(value: string, max = MAX_VALUE_LENGTH): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function textEvidence(label: string, value: string, detail?: string): FindingEvidence {
  const evidence: FindingEvidence = { type: 'text', label, value: truncate(value) };
  if (detail !== undefined) {
    evidence.detail = detail;
  }
  return evidence;
}

export function referenceEvidence(label: string, value: string): FindingEvidence {
  return { type: 'reference', label, value: truncate(value) };
}

export function attributeEvidence(label: string, value: string): FindingEvidence {
  return { type: 'attribute', label, value: truncate(value) };
}

export function metricEvidence(label: string, value: string): FindingEvidence {
  return { type: 'metric', label, value };
}

export const MANUAL_NOTE = 'Manual fix only: this auditor never modifies the website.';
export const NO_RANKING_CLAIM = 'Optional schema properties are recommendations; they are not treated as a ranking requirement.';
