import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTrackingData } from '../input.js';
import type { PageTrackingEvidence, TrackingTagEvidence } from '../types.js';
import { activeTagsFor, tagsCollected } from '../tracking-helpers.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  metricEvidence,
  referenceEvidence,
  textEvidence,
  trackingStateMetadata,
} from '../evidence.js';

function duplicateTagFinding(
  page: PageTrackingEvidence,
  provider: string,
  label: string,
  tags: TrackingTagEvidence[],
): FindingInput | undefined {
  if (tags.length <= 1) {
    return undefined;
  }
  const identifiers = new Set(
    tags
      .map((tag) => tag.identifier)
      .filter((identifier): identifier is string => typeof identifier === 'string' && identifier.trim() !== ''),
  );
  const sameIdentifier = identifiers.size <= 1;
  return {
    title: `Duplicate ${label} installations`,
    description: sameIdentifier
      ? `${page.url} installs ${label} ${tags.length} times${identifiers.size === 1 ? ` with the same identifier (${[...identifiers][0]})` : ''}, which can double-count events.`
      : `${page.url} installs ${label} with ${identifiers.size} different identifiers. Verify that multiple properties are intentional.`,
    severity: sameIdentifier ? 'medium' : 'low',
    classification: sameIdentifier ? 'confirmed' : 'heuristic',
    confidence: 'high',
    key: `${page.url}#duplicate-${provider}`,
    location: page.url,
    evidence: [
      referenceEvidence('Page', page.url),
      textEvidence('Provider', label),
      metricEvidence('Installations', String(tags.length)),
      textEvidence('Identifiers', identifiers.size > 0 ? [...identifiers].join(', ') : '(none detected)'),
      ...tags.slice(0, 5).map((tag) => attributeEvidence(
        'Installation',
        tag.selector ?? tag.scriptUrl ?? tag.detection ?? 'detected',
      )),
    ],
    recommendation: `Keep one installation per property unless multiple properties are intentional. ${MANUAL_NOTE}`,
    metadata: trackingStateMetadata('confirmed', { provider, duplicates: tags.length }),
  };
}

function createDuplicateRule(
  spec: { id: string; title: string; provider: string; label: string; tags: string[] },
): AuditRule {
  return {
    id: spec.id,
    title: spec.title,
    description: `More than one ${spec.label} installation on a page can double-count events.`,
    category: 'analytics',
    defaultSeverity: 'medium',
    tags: ['tracking', 'installation', ...spec.tags],
    evaluate(context) {
      const data = getTrackingData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        if (!tagsCollected(page)) {
          continue;
        }
        const finding = duplicateTagFinding(
          page,
          spec.provider,
          spec.label,
          activeTagsFor(page, spec.provider),
        );
        if (finding !== undefined) {
          findings.push(finding);
        }
      }
      return findings;
    },
  };
}

/** Rule 2: duplicate GA4 installations. */
export const duplicateGa4Rule: AuditRule = createDuplicateRule({
  id: 'tracking.duplicate-ga4',
  title: 'Duplicate Google Analytics installations',
  provider: 'ga4',
  label: 'Google Analytics 4',
  tags: ['ga4'],
});

/** Rule 3: duplicate GTM containers. */
export const duplicateGtmRule: AuditRule = createDuplicateRule({
  id: 'tracking.duplicate-gtm',
  title: 'Duplicate Google Tag Manager containers',
  provider: 'gtm',
  label: 'Google Tag Manager',
  tags: ['gtm'],
});

/** Rule 4: duplicate Meta Pixel installations. */
export const duplicateMetaPixelRule: AuditRule = createDuplicateRule({
  id: 'tracking.duplicate-meta-pixel',
  title: 'Duplicate Meta Pixel installations',
  provider: 'meta-pixel',
  label: 'Meta Pixel',
  tags: ['meta-pixel'],
});
