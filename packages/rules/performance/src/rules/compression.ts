import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getPerformanceData } from '../input.js';
import { isCompressibleResource, isCompressed } from '../resource-helpers.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  formatBytes,
  metricEvidence,
  referenceEvidence,
  textEvidence,
} from '../evidence.js';

/** Rule 2: compressible responses served without content encoding. */
export const missingCompressionRule: AuditRule = {
  id: 'performance.missing-compression',
  title: 'Missing compression on compressible resources',
  description: 'Text-based resources should be served with gzip or brotli compression.',
  category: 'performance',
  defaultSeverity: 'medium',
  tags: ['performance', 'compression', 'network'],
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
      page.resources.forEach((resource, index) => {
        if (!isCompressibleResource(resource)) {
          return;
        }
        const compressed = isCompressed(resource.contentEncoding);
        if (compressed === undefined || compressed) {
          return;
        }
        findings.push({
          title: 'Resource is served without compression',
          description: `The ${resource.type} ${resource.url} on ${page.url} is compressible but has no Content-Encoding.`,
          key: `${page.url}#compression-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            attributeEvidence('Resource', resource.url),
            textEvidence('Content type', resource.contentType ?? '(unknown)'),
            textEvidence('Content-Encoding', resource.contentEncoding === null ? '(missing header)' : '(none)'),
            ...(resource.transferSizeBytes !== undefined && resource.transferSizeBytes !== null
              ? [metricEvidence('Transfer size', formatBytes(resource.transferSizeBytes))]
              : []),
          ],
          recommendation: `Enable gzip or brotli for text-based responses. Already-compressed formats are excluded. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
