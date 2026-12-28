import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTrackingData } from '../input.js';
import type { PageTrackingEvidence } from '../types.js';
import {
  CONSENT_DISCLAIMER,
  MANUAL_NOTE,
  metricEvidence,
  referenceEvidence,
  textEvidence,
  trackingStateMetadata,
} from '../evidence.js';

function trackingPresent(page: PageTrackingEvidence): boolean {
  return (page.tags ?? []).length > 0 || (page.requests ?? []).length > 0;
}

/** Rule 13: no recognizable consent interface (technical observation only). */
export const missingConsentInterfaceRule: AuditRule = {
  id: 'tracking.missing-consent-interface',
  title: 'No recognizable consent interface detected',
  description: 'No consent interface was recognized on a page that runs tracking.',
  category: 'analytics',
  defaultSeverity: 'low',
  tags: ['tracking', 'consent'],
  evaluate(context) {
    const data = getTrackingData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const consent = page.consent;
      if (consent === undefined || consent === null || consent.detected !== false) {
        continue;
      }
      if (!trackingPresent(page)) {
        continue;
      }
      findings.push({
        title: 'No consent interface detected alongside tracking',
        description: `${page.url} runs tracking but no recognizable consent interface was detected.`,
        classification: 'heuristic',
        confidence: 'medium',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Consent interface', 'not detected'),
          metricEvidence('Tags on page', String((page.tags ?? []).length)),
          textEvidence('Disclaimer', CONSENT_DISCLAIMER),
        ],
        recommendation: `Confirm the consent setup with the site owner. ${CONSENT_DISCLAIMER} ${MANUAL_NOTE}`,
        metadata: trackingStateMetadata('manual-review'),
      });
    }
    return findings;
  },
};

/** Rule 14: tracking requests observed before consent. */
export const trackingBeforeConsentRule: AuditRule = {
  id: 'tracking.before-consent',
  title: 'Tracking activity observed before consent',
  description: 'Tracking requests were observed before consent was granted.',
  category: 'analytics',
  defaultSeverity: 'medium',
  tags: ['tracking', 'consent'],
  evaluate(context) {
    const data = getTrackingData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const consent = page.consent;
      if (consent === undefined || consent === null) {
        continue;
      }
      const measuredBefore = consent.beforeConsentRequests;
      const derivedBefore = consent.recorded === 'denied'
        ? undefined
        : (page.requests ?? []).filter((request) => request.consentGranted === false).length;
      const before = measuredBefore ?? derivedBefore;
      if (before === undefined || before === null || before <= 0) {
        continue;
      }
      findings.push({
        title: 'Tracking fired before consent',
        description: `${page.url} shows ${before} tracking request(s) before consent was granted.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          metricEvidence('Requests before consent', String(before)),
          ...(consent.recorded !== undefined && consent.recorded !== null
            ? [textEvidence('Recorded consent state', consent.recorded)]
            : []),
          textEvidence('Disclaimer', CONSENT_DISCLAIMER),
        ],
        recommendation: `Review the consent gating implementation with the site owner. ${CONSENT_DISCLAIMER} ${MANUAL_NOTE}`,
        metadata: trackingStateMetadata('observed'),
      });
    }
    return findings;
  },
};
