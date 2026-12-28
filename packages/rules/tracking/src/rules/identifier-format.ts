import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TrackingConfig } from '../config.js';
import { getTrackingData } from '../input.js';
import { allTags, compilePattern, resolveProviders } from '../tracking-helpers.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  referenceEvidence,
  textEvidence,
  trackingStateMetadata,
} from '../evidence.js';

/** Rule 5: identifier format validation for known providers. */
export function createInvalidIdentifierRule(config: TrackingConfig): AuditRule {
  return {
    id: 'tracking.invalid-identifier',
    title: 'Invalid tracking identifier format',
    description: 'Detected identifiers must match the provider format.',
    category: 'analytics',
    defaultSeverity: 'medium',
    tags: ['tracking', 'installation', 'identifiers'],
    evaluate(context) {
      const data = getTrackingData(context);
      if (data === undefined) {
        return [];
      }
      const providers = resolveProviders(config, data);
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        (page.tags ?? []).forEach((tag, index) => {
          const provider = providers.find((candidate) => candidate.id === tag.provider);
          const pattern = compilePattern(provider?.identifierPattern);
          if (provider === undefined || pattern === undefined) {
            return;
          }
          const identifier = tag.identifier;
          if (typeof identifier !== 'string' || identifier.trim() === '') {
            return;
          }
          if (pattern.test(identifier.trim())) {
            return;
          }
          findings.push({
            title: 'Tracking identifier has an invalid format',
            description: `${page.url} contains a ${provider.name} identifier that does not match the expected format.`,
            key: `${page.url}#identifier-${index + 1}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('Provider', provider.name),
              attributeEvidence('Identifier', identifier),
              textEvidence('Expected format', provider.identifierPattern ?? '(unknown)'),
            ],
            recommendation: `Verify the identifier in the provider admin. ${MANUAL_NOTE}`,
            metadata: trackingStateMetadata('confirmed', { provider: provider.id }),
          });
        });
      }
      return findings;
    },
  };
}

/** Rule 6: legacy Universal Analytics detection. */
export const legacyUniversalAnalyticsRule: AuditRule = {
  id: 'tracking.legacy-universal-analytics',
  title: 'Legacy Universal Analytics detected',
  description: 'Universal Analytics no longer processes data; only detection evidence is reported.',
  category: 'analytics',
  defaultSeverity: 'medium',
  tags: ['tracking', 'ga4', 'legacy'],
  evaluate(context) {
    const data = getTrackingData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const { page, tag, index } of allTags(data.pages)) {
      const identifier = tag.identifier ?? '';
      const legacy = tag.provider === 'ua' || /^UA-\d{4,}-\d+$/i.test(identifier);
      if (!legacy) {
        continue;
      }
      findings.push({
        title: 'Legacy Universal Analytics property detected',
        description: `${page.url} still references a Universal Analytics property${identifier !== '' ? ` (${identifier})` : ''}, which no longer processes hits.`,
        key: `${page.url}#ua-${index + 1}`,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Provider', 'Universal Analytics (legacy)'),
          ...(identifier !== '' ? [attributeEvidence('Identifier', identifier)] : []),
          textEvidence('Tag state', tag.state),
        ],
        recommendation: `Confirm GA4 coverage and remove the legacy snippet when appropriate. ${MANUAL_NOTE}`,
        metadata: trackingStateMetadata('confirmed', { provider: 'ua' }),
      });
    }
    return findings;
  },
};
