import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTrackingData } from '../input.js';
import {
  CONSENT_DISCLAIMER,
  MANUAL_NOTE,
  metricEvidence,
  referenceEvidence,
  textEvidence,
  trackingStateMetadata,
} from '../evidence.js';

/** Rule 15: tracking inconsistent with the recorded consent state. */
export const inconsistentConsentStateRule: AuditRule = {
  id: 'tracking.consent-inconsistency',
  title: 'Tracking inconsistent with recorded consent state',
  description: 'Observed tracking activity contradicts the recorded consent state.',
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
      if (consent.recorded === 'denied') {
        const deniedRequests = consent.requestsWhileDenied
          ?? (page.requests ?? []).filter((request) => request.consentGranted === false).length;
        if (deniedRequests > 0) {
          findings.push({
            title: 'Tracking activity observed while consent was denied',
            description: `${page.url} shows ${deniedRequests} tracking request(s) while consent is recorded as denied.`,
            key: `${page.url}#consent-denied`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('Recorded consent state', 'denied'),
              metricEvidence('Requests while denied', String(deniedRequests)),
              textEvidence('Disclaimer', CONSENT_DISCLAIMER),
            ],
            recommendation: `Review the consent gating implementation. ${CONSENT_DISCLAIMER} ${MANUAL_NOTE}`,
            metadata: trackingStateMetadata('observed'),
          });
        }
      }
      if (consent.recorded === 'granted' && consent.gatingObserved === true) {
        findings.push({
          title: 'Tracking gated although consent is granted',
          description: `${page.url} blocks tracking requests although consent is recorded as granted, which may hide measurement issues.`,
          key: `${page.url}#consent-gated`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Recorded consent state', 'granted'),
            textEvidence('Gating observed', 'yes'),
            textEvidence('Disclaimer', CONSENT_DISCLAIMER),
          ],
          recommendation: `Verify the consent state propagation before treating tracking as broken. ${CONSENT_DISCLAIMER} ${MANUAL_NOTE}`,
          metadata: trackingStateMetadata('unverified'),
        });
      }
    }
    return findings;
  },
};
