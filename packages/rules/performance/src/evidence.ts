import type { FindingEvidence } from '@yoginetwork/contracts';
import type {
  DeviceType,
  LighthouseReportEvidence,
  MeasurementContext,
  MeasurementSource,
  PagePerformanceEvidence,
  ViewportEvidence,
} from './types.js';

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

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) {
    return 'n/a';
  }
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(2)} MB`;
  }
  if (bytes >= 1_000) {
    return `${(bytes / 1_000).toFixed(1)} KB`;
  }
  return `${Math.round(bytes)} B`;
}

export function formatMs(ms: number): string {
  return `${Math.round(ms)} ms`;
}

/** Source/device/viewport/conditions evidence required on every measurement finding. */
export function measurementEvidence(
  source: MeasurementSource,
  device?: DeviceType | null,
  viewport?: ViewportEvidence | null,
  conditions?: string | null,
  capturedAt?: string | null,
): FindingEvidence[] {
  const evidence: FindingEvidence[] = [textEvidence('Measurement source', source)];
  if (device !== undefined && device !== null) {
    evidence.push(textEvidence('Device', device));
  }
  if (viewport !== undefined && viewport !== null) {
    evidence.push(metricEvidence('Viewport (px)', `${viewport.width}x${viewport.height}`));
  }
  if (conditions !== undefined && conditions !== null && conditions !== '') {
    evidence.push(textEvidence('Test conditions', conditions));
  }
  if (capturedAt !== undefined && capturedAt !== null && capturedAt !== '') {
    evidence.push(textEvidence('Captured at', capturedAt));
  }
  return evidence;
}

/** Context evidence for a browser/lighthouse metric finding. */
export function pageMeasurementEvidence(page: PagePerformanceEvidence): FindingEvidence[] {
  const context: MeasurementContext | null | undefined = page.context;
  const metrics = page.metrics;
  const source: MeasurementSource = metrics?.source ?? context?.source ?? 'browser';
  return measurementEvidence(
    source,
    metrics?.device ?? context?.device,
    context?.viewport,
    context?.conditions,
    context?.capturedAt,
  );
}

/** Context evidence for Lighthouse audit findings. */
export function lighthouseEvidence(page: PagePerformanceEvidence): FindingEvidence[] {
  const lighthouse: LighthouseReportEvidence | null | undefined = page.lighthouse;
  const evidence: FindingEvidence[] = [textEvidence('Measurement source', 'lighthouse')];
  if (lighthouse?.formFactor !== undefined && lighthouse?.formFactor !== null) {
    evidence.push(textEvidence('Device', lighthouse.formFactor));
  }
  if (lighthouse?.throttlingMethod !== undefined && lighthouse?.throttlingMethod !== null) {
    evidence.push(textEvidence('Throttling', lighthouse.throttlingMethod));
  }
  if (lighthouse?.lighthouseVersion !== undefined && lighthouse?.lighthouseVersion !== null) {
    evidence.push(textEvidence('Lighthouse version', lighthouse.lighthouseVersion));
  }
  if (lighthouse?.fetchTime !== undefined && lighthouse?.fetchTime !== null) {
    evidence.push(textEvidence('Report fetch time', lighthouse.fetchTime));
  }
  return evidence;
}
