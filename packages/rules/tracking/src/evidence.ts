import type { FindingEvidence } from '@yoginetwork/contracts';
import type { TrackingState } from './types.js';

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
export const CONSENT_DISCLAIMER =
  'This is a technical observation only, not a legal compliance conclusion.';
export const UNOBSERVED_NOTE =
  'Absence of observed activity is not proof that tracking is broken; it may be consent-gated or server-side.';

/** Metadata that records the evidence state behind a finding. */
export function trackingStateMetadata(
  state: 'confirmed' | 'observed' | 'unverified' | 'manual-review',
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return { trackingState: state, ...extra };
}

export function isActiveState(state: TrackingState): boolean {
  return state === 'installed' || state === 'loaded' || state === 'firing';
}
