import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { PerformanceConfig } from '../config.js';
import { getPerformanceData } from '../input.js';
import { MANUAL_NOTE, formatBytes, metricEvidence, referenceEvidence } from '../evidence.js';
import { totalTransferBytes } from './resources.js';

/** Rule 9: excessive image weight. */
export function createExcessiveImageBytesRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.excessive-image-bytes',
    title: 'Excessive image size',
    description: 'Large image payloads dominate page weight on many sites.',
    category: 'performance',
    defaultSeverity: 'medium',
    tags: ['performance', 'resources', 'images'],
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
        const { total, measured, count } = totalTransferBytes(page.resources, 'image');
        if (measured === 0 || total <= config.imageBytes) {
          continue;
        }
        findings.push({
          title: 'Excessive image size',
          description: `${page.url} transfers ${formatBytes(total)} of images, above the configured ${formatBytes(config.imageBytes)}.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Image transfer size', formatBytes(total)),
            metricEvidence('Configured threshold', formatBytes(config.imageBytes)),
            metricEvidence('Images measured', `${measured}/${count}`),
          ],
          recommendation: `Compress images, use modern formats and serve responsive sizes. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 10: too many network requests. */
export function createExcessiveRequestsRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.excessive-requests',
    title: 'Excessive network requests',
    description: 'Many requests increase latency and connection overhead.',
    category: 'performance',
    defaultSeverity: 'low',
    tags: ['performance', 'resources', 'requests'],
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
        const count = page.resources.length;
        if (count <= config.maxNetworkRequests) {
          continue;
        }
        findings.push({
          title: 'High number of network requests',
          description: `${page.url} issued ${count} resource requests, above the configured ${config.maxNetworkRequests}.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Requests', String(count)),
            metricEvidence('Configured maximum', String(config.maxNetworkRequests)),
          ],
          recommendation: `Combine or defer non-critical requests where it does not hurt caching. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}
