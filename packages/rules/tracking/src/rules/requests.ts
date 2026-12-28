import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTrackingData } from '../input.js';
import { redactUrl } from '../redact.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  metricEvidence,
  referenceEvidence,
  textEvidence,
  trackingStateMetadata,
} from '../evidence.js';

/** Rule 7: tracking scripts that failed to load. */
export const failedTrackingScriptsRule: AuditRule = {
  id: 'tracking.failed-script-request',
  title: 'Failed tracking script requests',
  description: 'Tracking scripts that failed to load cannot fire (unless server-side tags exist).',
  category: 'analytics',
  defaultSeverity: 'medium',
  tags: ['tracking', 'requests', 'failed'],
  evaluate(context) {
    const data = getTrackingData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.tags === undefined || page.tags === null) {
        continue;
      }
      page.tags.forEach((tag, index) => {
        if (tag.state !== 'failed') {
          return;
        }
        findings.push({
          title: 'Tracking script failed to load',
          description: `A ${tag.provider} tracking script on ${page.url} failed to load.`,
          key: `${page.url}#failed-tag-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Provider', tag.provider),
            textEvidence('Tag state', 'failed'),
            ...(tag.identifier !== undefined && tag.identifier !== null
              ? [attributeEvidence('Identifier', tag.identifier)]
              : []),
            ...(tag.scriptUrl !== undefined && tag.scriptUrl !== null
              ? [attributeEvidence('Script URL', redactUrl(tag.scriptUrl))]
              : []),
            ...(tag.details !== undefined && tag.details !== null
              ? [textEvidence('Details', tag.details)]
              : []),
          ],
          recommendation: `Check the script URL, network blocking and consent configuration. Server-side tagging may still collect data. ${MANUAL_NOTE}`,
          metadata: trackingStateMetadata('confirmed', { provider: tag.provider }),
        });
      });
    }
    return findings;
  },
};

/** Rule 8: observed tracking requests returning errors. */
export const trackingRequestErrorsRule: AuditRule = {
  id: 'tracking.request-error',
  title: 'Tracking requests returning errors',
  description: 'Network observations include tracking requests that failed or returned errors.',
  category: 'analytics',
  defaultSeverity: 'medium',
  tags: ['tracking', 'requests', 'errors'],
  evaluate(context) {
    const data = getTrackingData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.requests === undefined || page.requests === null) {
        continue;
      }
      page.requests.forEach((request, index) => {
        if (request.provider === undefined || request.provider === null) {
          return;
        }
        const errored = request.failed === true
          || (request.statusCode !== undefined && request.statusCode !== null && request.statusCode >= 400);
        if (!errored) {
          return;
        }
        // A request blocked while consent is denied is expected gating, not an error.
        if (request.consentGranted === false) {
          return;
        }
        findings.push({
          title: 'Tracking request returned an error',
          description: `A ${request.provider} request from ${page.url} failed${request.statusCode !== undefined && request.statusCode !== null ? ` with HTTP ${request.statusCode}` : ''}.`,
          key: `${page.url}#request-error-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Provider', request.provider),
            attributeEvidence('Request URL', redactUrl(request.url)),
            ...(request.statusCode !== undefined && request.statusCode !== null
              ? [metricEvidence('HTTP status', String(request.statusCode))]
              : []),
            ...(request.resourceType !== undefined && request.resourceType !== null
              ? [textEvidence('Resource type', request.resourceType)]
              : []),
          ],
          recommendation: `Investigate the failing endpoint or blocking rule. Consent-gated requests are excluded. ${MANUAL_NOTE}`,
          metadata: trackingStateMetadata('observed', { provider: request.provider }),
        });
      });
    }
    return findings;
  },
};
