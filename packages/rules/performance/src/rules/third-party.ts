import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { PerformanceConfig } from '../config.js';
import { getPerformanceData } from '../input.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  formatMs,
  measurementEvidence,
  metricEvidence,
  referenceEvidence,
  textEvidence,
} from '../evidence.js';

const MAX_THIRD_PARTY_FINDINGS = 10;

/** Rule 11: slow third-party resources (measured duration). */
export function createSlowThirdPartyRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.slow-third-party',
    title: 'Slow third-party resources',
    description: 'Third-party requests above the configured duration add avoidable latency.',
    category: 'performance',
    defaultSeverity: 'medium',
    tags: ['performance', 'third-party'],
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
        const slow = page.resources
          .map((resource, index) => ({ resource, index }))
          .filter(({ resource }) => resource.thirdParty === true
            && resource.durationMs !== undefined
            && resource.durationMs !== null
            && resource.durationMs > config.thirdPartySlowMs)
          .slice(0, MAX_THIRD_PARTY_FINDINGS);

        for (const { resource, index } of slow) {
          const duration = resource.durationMs ?? 0;
          findings.push({
            title: 'Slow third-party resource',
            description: `The third-party ${resource.type} ${resource.url} on ${page.url} took ${formatMs(duration)}, above the configured ${formatMs(config.thirdPartySlowMs)}.`,
            key: `${page.url}#third-party-${index + 1}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              attributeEvidence('Resource', resource.url),
              textEvidence('Resource type', resource.type),
              ...measurementEvidence(
                'http',
                page.context?.device,
                page.context?.viewport,
                page.context?.conditions,
              ),
              metricEvidence('Duration', formatMs(duration)),
              metricEvidence('Configured threshold', formatMs(config.thirdPartySlowMs)),
            ],
            recommendation: `Review whether the third party is required, defer it, or host the functionality locally. ${MANUAL_NOTE}`,
          });
        }
      }
      return findings;
    },
  };
}
