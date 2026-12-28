import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { PerformanceConfig } from '../config.js';
import { getPerformanceData } from '../input.js';
import type { ResourceEvidence, ResourceType } from '../types.js';
import { MANUAL_NOTE, formatBytes, metricEvidence, referenceEvidence } from '../evidence.js';

export function totalTransferBytes(
  resources: readonly ResourceEvidence[],
  type?: ResourceType,
): { total: number; measured: number; count: number } {
  const relevant = type === undefined
    ? resources
    : resources.filter((resource) => resource.type === type);
  let total = 0;
  let measured = 0;
  for (const resource of relevant) {
    if (resource.transferSizeBytes !== undefined && resource.transferSizeBytes !== null) {
      total += resource.transferSizeBytes;
      measured += 1;
    }
  }
  return { total, measured, count: relevant.length };
}

interface WeightSpec {
  id: string;
  title: string;
  description: string;
  type?: ResourceType;
  label: string;
  threshold: number;
  tags: string[];
}

function createWeightRule(spec: WeightSpec): AuditRule {
  return {
    id: spec.id,
    title: spec.title,
    description: spec.description,
    category: 'performance',
    defaultSeverity: 'medium',
    tags: spec.tags,
    evaluate(context) {
      const data = getPerformanceData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        if (page.resources === undefined || page.resources === null) {
          continue;
        }
        const { total, measured, count } = totalTransferBytes(page.resources, spec.type);
        if (measured === 0 || total <= spec.threshold) {
          continue;
        }
        findings.push({
          title: spec.title,
          description: `${page.url} transfers ${formatBytes(total)} of ${spec.label}, above the configured ${formatBytes(spec.threshold)}.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence(spec.label, formatBytes(total)),
            metricEvidence('Configured threshold', formatBytes(spec.threshold)),
            metricEvidence('Resources measured', `${measured}/${count}`),
          ],
          recommendation: `Reduce ${spec.label} where it does not serve users. Size thresholds are heuristics. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 6: excessive total page weight. */
export function createTotalPageWeightRule(config: PerformanceConfig): AuditRule {
  return createWeightRule({
    id: 'performance.excessive-page-weight',
    title: 'Excessive total page weight',
    description: 'Large total transfer sizes slow down loading, especially on mobile networks.',
    label: 'total transfer size',
    threshold: config.totalPageWeightBytes,
    tags: ['performance', 'resources', 'weight'],
  });
}

/** Rule 7: excessive JavaScript size. */
export function createExcessiveJavaScriptRule(config: PerformanceConfig): AuditRule {
  return createWeightRule({
    id: 'performance.excessive-javascript',
    title: 'Excessive JavaScript size',
    description: 'Large JavaScript bundles cost network and main-thread time.',
    type: 'script',
    label: 'JavaScript transfer size',
    threshold: config.javascriptBytes,
    tags: ['performance', 'resources', 'javascript'],
  });
}

/** Rule 8: excessive CSS size. */
export function createExcessiveCssRule(config: PerformanceConfig): AuditRule {
  return createWeightRule({
    id: 'performance.excessive-css',
    title: 'Excessive CSS size',
    description: 'Large stylesheets delay rendering.',
    type: 'stylesheet',
    label: 'CSS transfer size',
    threshold: config.cssBytes,
    tags: ['performance', 'resources', 'css'],
  });
}
