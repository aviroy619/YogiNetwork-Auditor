import type { FindingEvidence } from '@yoginetwork/contracts';

const MAX_VALUE_LENGTH = 160;

/** Truncates long extracted values so reports stay readable. */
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
