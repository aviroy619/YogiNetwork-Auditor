import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTrackingData } from '../input.js';
import {
  activeTagsFor,
  normalizePageUrl,
  providerActivityInPage,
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

/** Rule 9: inconsistent analytics identifiers across pages. */
export const inconsistentIdentifiersRule: AuditRule = {
  id: 'tracking.inconsistent-identifiers',
  title: 'Inconsistent analytics identifiers across pages',
  description: 'Pages using the same provider should normally share identifiers.',
  category: 'analytics',
  defaultSeverity: 'medium',
  tags: ['tracking', 'consistency'],
  evaluate(context) {
    const data = getTrackingData(context);
    if (data === undefined) {
      return [];
    }
    const byProvider = new Map<string, Map<string, string[]>>();
    for (const page of data.pages) {
      for (const tag of activeTagsFor(page)) {
        if (typeof tag.identifier !== 'string' || tag.identifier.trim() === '') {
          continue;
        }
        const providerMap = byProvider.get(tag.provider) ?? new Map<string, string[]>();
        const pages = providerMap.get(tag.identifier) ?? [];
        pages.push(page.url);
        providerMap.set(tag.identifier, pages);
        byProvider.set(tag.provider, providerMap);
      }
    }
    const findings: FindingInput[] = [];
    for (const [provider, identifiers] of byProvider) {
      if (identifiers.size <= 1) {
        continue;
      }
      const summary = [...identifiers.entries()]
        .slice(0, 5)
        .map(([identifier, pages]) => `${identifier} on ${pages.slice(0, 3).join(', ')}`)
        .join(' | ');
      findings.push({
        title: 'Analytics identifiers differ across pages',
        description: `The ${provider} provider uses ${identifiers.size} different identifiers across the audited pages.`,
        classification: 'heuristic',
        confidence: 'high',
        key: `${context.target.url}#inconsistent-${provider}`,
        location: context.target.url,
        evidence: [
          referenceEvidence('Audited site', context.target.url),
          textEvidence('Provider', provider),
          metricEvidence('Distinct identifiers', String(identifiers.size)),
          textEvidence('Identifiers and pages', summary),
        ],
        recommendation: `Verify whether multiple properties are intentional; otherwise use one identifier. ${MANUAL_NOTE}`,
        metadata: trackingStateMetadata('observed', { provider }),
      });
    }
    return findings;
  },
};

/** Rule 10: expected providers missing on selected pages. */
export const missingExpectedTagsRule: AuditRule = {
  id: 'tracking.missing-expected-tags',
  title: 'Missing expected tracking tags',
  description: 'Configured pages should include their expected tracking providers.',
  category: 'analytics',
  defaultSeverity: 'low',
  tags: ['tracking', 'expectations'],
  evaluate(context) {
    const data = getTrackingData(context);
    if (data === undefined) {
      return [];
    }
    const requiredPages = data.expectations?.requiredPages;
    if (requiredPages === undefined || requiredPages === null) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const requirement of requiredPages) {
      const page = data.pages.find(
        (candidate) => normalizePageUrl(candidate.url) === normalizePageUrl(requirement.url),
      );
      if (page === undefined || page.serverSide === true) {
        continue;
      }
      if (!tagsCollected(page) && (page.requests === undefined || page.requests === null)) {
        continue;
      }
      const missing = requirement.providers.filter(
        (provider) => !providerActivityInPage(page, provider),
      );
      if (missing.length === 0) {
        continue;
      }
      findings.push({
        title: 'Expected tracking providers are missing',
        description: `${page.url} does not show the expected provider(s): ${missing.join(', ')}.`,
        classification: 'heuristic',
        confidence: 'medium',
        key: `${page.url}#expected-missing`,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Expected providers', requirement.providers.join(', ')),
          textEvidence('Missing providers', missing.join(', ')),
        ],
        recommendation: `Verify the configuration for this page. ${UNOBSERVED_NOTE} ${MANUAL_NOTE}`,
        metadata: trackingStateMetadata('unverified', { missingProviders: missing }),
      });
    }
    return findings;
  },
};
