import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTrackingData } from '../input.js';
import { decodeSafely, redactSensitive } from '../redact.js';
import {
  MANUAL_NOTE,
  metricEvidence,
  referenceEvidence,
  textEvidence,
  trackingStateMetadata,
} from '../evidence.js';

/** Rule 16: potential personal information in tracking payloads (redacted). */
export const piiInPayloadsRule: AuditRule = {
  id: 'tracking.potential-pii',
  title: 'Potential personal information in tracking payloads',
  description: 'Observed tracking payloads contain values that look like emails or phone numbers.',
  category: 'analytics',
  defaultSeverity: 'high',
  tags: ['tracking', 'privacy', 'pii'],
  evaluate(context) {
    const data = getTrackingData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      let emails = 0;
      let phones = 0;
      const redactedSamples: string[] = [];
      for (const sample of (page.payloadSamples ?? []).slice(0, 10)) {
        const result = redactSensitive(decodeSafely(sample));
        emails += result.emails;
        phones += result.phones;
        if (result.emails > 0 || result.phones > 0) {
          redactedSamples.push(result.text.slice(0, 120));
        }
      }
      for (const request of (page.requests ?? []).slice(0, 20)) {
        const result = redactSensitive(decodeSafely(request.url));
        emails += result.emails;
        phones += result.phones;
      }
      if (emails + phones === 0) {
        continue;
      }
      findings.push({
        title: 'Potential personal information sent to tracking endpoints',
        description: `${page.url} shows ${emails} email-like and ${phones} phone-like value(s) in tracking payloads. Values are redacted in this report.`,
        classification: 'heuristic',
        confidence: 'medium',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          metricEvidence('Email-like values', String(emails)),
          metricEvidence('Phone-like values', String(phones)),
          ...redactedSamples.slice(0, 3).map((sample) => textEvidence('Redacted payload', sample)),
          textEvidence('Note', 'Sensitive values are redacted before reporting.'),
        ],
        recommendation: `Review what the tracking configuration sends and remove unnecessary personal data. ${MANUAL_NOTE}`,
        metadata: trackingStateMetadata('manual-review'),
      });
    }
    return findings;
  },
};
