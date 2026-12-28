import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TrackingConfig } from '../config.js';
import { getTrackingData } from '../input.js';
import {
  MANUAL_NOTE,
  metricEvidence,
  referenceEvidence,
  textEvidence,
  trackingStateMetadata,
} from '../evidence.js';

/** Rule 11: duplicate observed pageview events. */
export function createDuplicatePageviewsRule(config: TrackingConfig): AuditRule {
  return {
    id: 'tracking.duplicate-pageviews',
    title: 'Duplicate observed pageview events',
    description: 'More than one pageview per page load inflates reporting.',
    category: 'analytics',
    defaultSeverity: 'medium',
    tags: ['tracking', 'events'],
    evaluate(context) {
      const data = getTrackingData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const count = page.pageviewCount;
        if (count === undefined || count === null || count <= config.maxPageviewsPerPage) {
          continue;
        }
        findings.push({
          title: 'Duplicate pageview events observed',
          description: `${page.url} sent ${count} pageview events, above the configured ${config.maxPageviewsPerPage}.`,
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Pageview events', String(count)),
            metricEvidence('Configured maximum', String(config.maxPageviewsPerPage)),
          ],
          recommendation: `Locate the duplicate pageview call (often a duplicate tag configuration). ${MANUAL_NOTE}`,
          metadata: trackingStateMetadata('observed'),
        });
      }
      return findings;
    },
  };
}

/** Rule 12: multiple observed conversion events for the same action. */
export function createDuplicateConversionsRule(config: TrackingConfig): AuditRule {
  return {
    id: 'tracking.duplicate-conversion-events',
    title: 'Multiple observed conversion events for one action',
    description: 'The same conversion action should normally be reported once per occurrence.',
    category: 'analytics',
    defaultSeverity: 'medium',
    tags: ['tracking', 'events', 'conversions'],
    evaluate(context) {
      const data = getTrackingData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        if (page.conversionEvents === undefined || page.conversionEvents === null) {
          continue;
        }
        const totals = new Map<string, { total: number; providers: Set<string> }>();
        for (const event of page.conversionEvents) {
          const entry = totals.get(event.name) ?? { total: 0, providers: new Set<string>() };
          entry.total += event.count ?? 1;
          if (event.provider !== undefined && event.provider !== null) {
            entry.providers.add(event.provider);
          }
          totals.set(event.name, entry);
        }
        for (const [name, entry] of totals) {
          if (entry.total <= config.maxConversionEventsPerAction) {
            continue;
          }
          findings.push({
            title: `Conversion event "${name}" was reported multiple times`,
            description: `${page.url} reported the "${name}" conversion ${entry.total} times, above the configured ${config.maxConversionEventsPerAction}.`,
            key: `${page.url}#conversion-${name}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('Event', name),
              metricEvidence('Observed count', String(entry.total)),
              metricEvidence('Configured maximum', String(config.maxConversionEventsPerAction)),
              ...(entry.providers.size > 0
                ? [textEvidence('Providers', [...entry.providers].join(', '))]
                : []),
            ],
            recommendation: `Verify the trigger fires once per conversion. ${MANUAL_NOTE}`,
            metadata: trackingStateMetadata('observed', { event: name }),
          });
        }
      }
      return findings;
    },
  };
}
