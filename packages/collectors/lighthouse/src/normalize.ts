import type {
  LighthouseAuditEvidence,
  LighthouseAuditItem,
  LighthouseReportEvidence,
  LighthouseThrottlingEvidence,
  PerformanceMetricsEvidence,
} from '@yoginetwork/rules-performance';
import type { LighthouseFormFactor, RawLhr } from './types.js';

/** Lighthouse audit ids behind the lab metrics we keep. */
const METRIC_AUDITS = {
  lcpMs: 'largest-contentful-paint',
  cls: 'cumulative-layout-shift',
  tbtMs: 'total-blocking-time',
  fcpMs: 'first-contentful-paint',
  speedIndexMs: 'speed-index',
  mainThreadWorkMs: 'mainthread-work-breakdown',
  domNodes: 'dom-size',
} as const;

const MAX_OPPORTUNITY_ITEMS = 25;
const THROTTLING_KEYS = [
  'rttMs',
  'throughputKbps',
  'requestLatencyMs',
  'downloadThroughputKbps',
  'uploadThroughputKbps',
  'cpuSlowdownMultiplier',
] as const;

function asRecord(value: unknown): Readonly<Record<string, unknown>> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function text(value: unknown, max = 500): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function itemOf(value: unknown): LighthouseAuditItem | null {
  const record = asRecord(value);
  if (record === null) {
    return null;
  }
  const node = asRecord(record['node']);
  return {
    url: text(record['url'], 2000),
    wastedBytes: num(record['wastedBytes']),
    wastedMs: num(record['wastedMs']),
    totalBytes: num(record['totalBytes']),
    transferSize: num(record['transferSize']),
    duration: num(record['duration']),
    label: text(record['label'], 200),
    node: node === null ? null : { selector: text(node['selector'], 300), snippet: text(node['snippet'], 300) },
  };
}

function auditOf(id: string, value: unknown): LighthouseAuditEvidence | null {
  const record = asRecord(value);
  if (record === null) {
    return null;
  }
  const details = asRecord(record['details']);
  const itemsValue = details?.['items'];
  const rawItems = Array.isArray(itemsValue) ? itemsValue : null;
  const items = rawItems === null
    ? null
    : rawItems.slice(0, MAX_OPPORTUNITY_ITEMS)
      .map((entry: unknown) => itemOf(entry))
      .filter((entry): entry is LighthouseAuditItem => entry !== null);
  return {
    id,
    score: num(record['score']),
    numericValue: num(record['numericValue']),
    displayValue: text(record['displayValue'], 200),
    details: details === null ? null : { items },
  };
}

function throttlingOf(settings: Readonly<Record<string, unknown>> | null): LighthouseThrottlingEvidence | null {
  const throttling = asRecord(settings?.['throttling']);
  if (throttling === null) {
    return null;
  }
  const evidence: LighthouseThrottlingEvidence = {};
  for (const key of THROTTLING_KEYS) {
    evidence[key] = num(throttling[key]);
  }
  return Object.values(evidence).some((value) => value !== null) ? evidence : null;
}

function throttlingMethodOf(value: unknown): LighthouseReportEvidence['throttlingMethod'] {
  return value === 'simulate' || value === 'devtools' || value === 'provided' ? value : null;
}

/**
 * Converts a Lighthouse result into the existing performance contracts.
 * Lab data only: the returned metrics have source "lighthouse" and no field data is produced.
 * A runtime error in the result fails the run instead of producing partial metrics.
 */
export function normalizeLighthouseResult(
  raw: RawLhr,
  formFactor: LighthouseFormFactor,
): { report: LighthouseReportEvidence; metrics: PerformanceMetricsEvidence } {
  const runtimeError = asRecord(raw['runtimeError']);
  if (runtimeError !== null) {
    const code = text(runtimeError['code'], 100) ?? 'UNKNOWN';
    throw new Error(`Lighthouse runtime error: ${code}`);
  }

  const settings = asRecord(raw['configSettings']);
  const categories = asRecord(raw['categories']);
  const performance = asRecord(categories?.['performance']);
  const rawAudits = asRecord(raw['audits']) ?? {};

  const audits: Record<string, LighthouseAuditEvidence> = {};
  for (const [id, value] of Object.entries(rawAudits)) {
    const details = asRecord(asRecord(value)?.['details']);
    const isMetric = Object.values(METRIC_AUDITS).some((metricId) => metricId === id);
    if (isMetric || details?.['type'] === 'opportunity') {
      const audit = auditOf(id, value);
      if (audit !== null) {
        audits[id] = audit;
      }
    }
  }

  const metricNumber = (key: keyof typeof METRIC_AUDITS): number | null =>
    num(asRecord(rawAudits[METRIC_AUDITS[key]])?.['numericValue']);

  const report: LighthouseReportEvidence = {
    lighthouseVersion: text(raw['lighthouseVersion'], 50),
    formFactor,
    throttlingMethod: throttlingMethodOf(settings?.['throttlingMethod']),
    throttling: throttlingOf(settings),
    emulatedUserAgent: text(settings?.['emulatedUserAgent'], 300),
    fetchTime: text(raw['fetchTime'], 50),
    performanceScore: num(performance?.['score']),
    audits,
  };

  const metrics: PerformanceMetricsEvidence = {
    source: 'lighthouse',
    device: formFactor,
    lcpMs: metricNumber('lcpMs'),
    cls: metricNumber('cls'),
    tbtMs: metricNumber('tbtMs'),
    fcpMs: metricNumber('fcpMs'),
    speedIndexMs: metricNumber('speedIndexMs'),
    mainThreadWorkMs: metricNumber('mainThreadWorkMs'),
    domNodes: metricNumber('domNodes'),
  };

  return { report, metrics };
}
