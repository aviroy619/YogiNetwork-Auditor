import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { Severity } from '@yoginetwork/contracts';
import type { PerformanceConfig } from '../config.js';
import { getPerformanceData } from '../input.js';
import {
  MANUAL_NOTE,
  metricEvidence,
  pageMeasurementEvidence,
  referenceEvidence,
} from '../evidence.js';

interface MetricSpec {
  id: string;
  title: string;
  description: string;
  field: 'lcpMs' | 'cls' | 'tbtMs' | 'fcpMs' | 'speedIndexMs';
  threshold: number;
  severity: Severity;
  label: string;
  format: (value: number) => string;
  recommendation: string;
}

function createLabMetricRule(spec: MetricSpec): AuditRule {
  return {
    id: spec.id,
    title: spec.title,
    description: spec.description,
    category: 'performance',
    defaultSeverity: spec.severity,
    tags: ['performance', 'metrics', 'lab'],
    evaluate(context) {
      const data = getPerformanceData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const metrics = page.metrics;
        if (metrics === undefined || metrics === null) {
          continue;
        }
        const value = metrics[spec.field];
        if (value === undefined || value === null || value <= spec.threshold) {
          continue;
        }
        findings.push({
          title: spec.title,
          description: `${page.url} measured ${spec.format(value)} for ${spec.label}, above the configured ${spec.format(spec.threshold)}.`,
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            ...pageMeasurementEvidence(page),
            metricEvidence(spec.label, spec.format(value)),
            metricEvidence('Configured threshold', spec.format(spec.threshold)),
            metricEvidence('Data type', 'lab/browser measurement'),
          ],
          recommendation: `${spec.recommendation} This is a lab measurement, not real-user field data. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 14: poor Largest Contentful Paint. */
export function createPoorLcpRule(config: PerformanceConfig): AuditRule {
  return createLabMetricRule({
    id: 'performance.poor-lcp',
    title: 'Poor Largest Contentful Paint',
    description: 'LCP measures when the main content becomes visible.',
    field: 'lcpMs',
    threshold: config.lcpMs,
    severity: 'medium',
    label: 'LCP',
    format: (value) => `${Math.round(value)} ms`,
    recommendation: 'Optimise the LCP image/resource (preload, compression, server response).',
  });
}

/** Rule 15: poor Cumulative Layout Shift. */
export function createPoorClsRule(config: PerformanceConfig): AuditRule {
  return createLabMetricRule({
    id: 'performance.poor-cls',
    title: 'Poor Cumulative Layout Shift',
    description: 'CLS quantifies unexpected layout movement.',
    field: 'cls',
    threshold: config.cls,
    severity: 'medium',
    label: 'CLS',
    format: (value) => value.toFixed(3),
    recommendation: 'Reserve space for images, embeds and dynamic content.',
  });
}

/** Rule 16: high Total Blocking Time. */
export function createHighTbtRule(config: PerformanceConfig): AuditRule {
  return createLabMetricRule({
    id: 'performance.high-tbt',
    title: 'High Total Blocking Time',
    description: 'TBT reflects main-thread blocking during load.',
    field: 'tbtMs',
    threshold: config.tbtMs,
    severity: 'medium',
    label: 'TBT',
    format: (value) => `${Math.round(value)} ms`,
    recommendation: 'Reduce long JavaScript tasks and defer non-critical scripts.',
  });
}

/** Rule 17: slow First Contentful Paint. */
export function createSlowFcpRule(config: PerformanceConfig): AuditRule {
  return createLabMetricRule({
    id: 'performance.slow-fcp',
    title: 'Slow First Contentful Paint',
    description: 'FCP measures when the first content is painted.',
    field: 'fcpMs',
    threshold: config.fcpMs,
    severity: 'medium',
    label: 'FCP',
    format: (value) => `${Math.round(value)} ms`,
    recommendation: 'Improve server response and remove render-blocking resources.',
  });
}

/** Rule 18: high Speed Index. */
export function createHighSpeedIndexRule(config: PerformanceConfig): AuditRule {
  return createLabMetricRule({
    id: 'performance.high-speed-index',
    title: 'High Speed Index',
    description: 'Speed Index estimates how quickly content is visibly populated.',
    field: 'speedIndexMs',
    threshold: config.speedIndexMs,
    severity: 'low',
    label: 'Speed Index',
    format: (value) => `${Math.round(value)} ms`,
    recommendation: 'Improve above-the-fold rendering and critical CSS.',
  });
}
