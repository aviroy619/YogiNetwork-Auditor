import type { FindingEvidence } from '@yoginetwork/contracts';
import type { AccessibilityFindingState } from './states.js';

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

export function htmlEvidence(html: string | null | undefined): FindingEvidence[] {
  return html !== null && html !== undefined && html !== ''
    ? [{ type: 'html', label: 'Element', value: truncate(html) }]
    : [];
}

export const MANUAL_NOTE = 'Manual fix only: this auditor never modifies the website.';

/** Explicit accessibility finding state, stored in `metadata.accessibilityState`. */
export function stateMetadata(
  state: AccessibilityFindingState,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return { accessibilityState: state, ...extra };
}
