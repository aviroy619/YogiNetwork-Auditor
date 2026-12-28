import type { AuditRule } from '@yoginetwork/contracts';
import type { TrackingConfig } from '../config.js';
import { getTrackingData } from '../input.js';
import {
  allTags,
  providerIdsByType,
  resolveProviders,
  tagsCollected,
} from '../tracking-helpers.js';
import {
  MANUAL_NOTE,
  UNOBSERVED_NOTE,
  metricEvidence,
  referenceEvidence,
  textEvidence,
  trackingStateMetadata,
} from '../evidence.js';

/** Rule 1: no recognized analytics within the observed scope. */
export function createNoAnalyticsRule(config: TrackingConfig): AuditRule {
  return {
    id: 'tracking.no-analytics-detected',
    title: 'No recognized analytics detected',
    description: 'No analytics provider was detected within the observed scope.',
    category: 'analytics',
    defaultSeverity: 'low',
    tags: ['tracking', 'analytics', 'installation'],
    evaluate(context) {
      const data = getTrackingData(context);
      if (data === undefined) {
        return [];
      }
      const collected = data.pages.filter(
        (page) => tagsCollected(page) || (page.requests !== undefined && page.requests !== null),
      );
      if (collected.length === 0 || data.pages.some((page) => page.serverSide === true)) {
        return [];
      }
      const providers = resolveProviders(config, data);
      // Session-recording/behaviour tools (e.g. Clarity) also count as analytics.
      const analyticsIds = new Set([
        ...providerIdsByType(providers, 'analytics'),
        ...providerIdsByType(providers, 'behavior'),
      ]);
      const detected = allTags(data.pages).some(({ tag }) => analyticsIds.has(tag.provider))
        || data.pages.some((page) => (page.requests ?? []).some(
          (request) => request.provider !== undefined
            && request.provider !== null
            && analyticsIds.has(request.provider),
        ));
      if (detected) {
        return [];
      }
      return [{
        title: 'No analytics detected in the observed scope',
        description: `No recognized analytics provider was found on ${collected.length} audited page(s).`,
        classification: 'heuristic',
        confidence: 'high',
        key: context.target.url,
        location: context.target.url,
        evidence: [
          referenceEvidence('Observed scope', context.target.url),
          metricEvidence('Pages observed', String(collected.length)),
          textEvidence('Providers expected', [...analyticsIds].join(', ')),
        ],
        recommendation: `Confirm whether analytics is intentionally absent. ${UNOBSERVED_NOTE} ${MANUAL_NOTE}`,
        metadata: trackingStateMetadata('unverified'),
      }];
    },
  };
}
