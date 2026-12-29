import type { AuditRule, FindingEvidence, FindingInput } from '@yoginetwork/contracts';
import { getTrackingData } from '../input.js';
import { decodeSafely, redactSensitive } from '../redact.js';
import type { NetworkObservation } from '../types.js';
import {
  MANUAL_NOTE,
  metricEvidence,
  referenceEvidence,
  textEvidence,
  trackingStateMetadata,
} from '../evidence.js';

/** Hosts that receive analytics/advertising hits. A request counts as a tracking payload only here. */
const TRACKING_ENDPOINTS: readonly RegExp[] = [
  /(^|\.)google-analytics\.com$/i,
  /(^|\.)analytics\.google\.com$/i,
  /(^|\.)googletagmanager\.com$/i,
  /(^|\.)doubleclick\.net$/i,
  /(^|\.)googleadservices\.com$/i,
  /(^|\.)facebook\.com$/i,
  /(^|\.)facebook\.net$/i,
  /(^|\.)clarity\.ms$/i,
  /(^|\.)bat\.bing\.com$/i,
  /(^|\.)px\.ads\.linkedin\.com$/i,
  /(^|\.)analytics\.tiktok\.com$/i,
];

function isTrackingRequest(request: NetworkObservation): boolean {
  if (typeof request.provider === 'string' && request.provider !== '') return true;
  try {
    const host = new URL(request.url).hostname;
    return TRACKING_ENDPOINTS.some((pattern) => pattern.test(host));
  } catch {
    return false;
  }
}

/** Request source shown in evidence: origin and path only, redacted, never the query string. */
function requestSource(url: string): string {
  try {
    const parsed = new URL(url);
    return redactSensitive(decodeSafely(`${parsed.origin}${parsed.pathname}`)).text;
  } catch {
    return redactSensitive(decodeSafely(url.split(/[?#]/)[0] ?? url)).text;
  }
}

interface Hit { source: string; redacted: string; emails: number; phones: number; }

function scan(source: string, text: string): Hit | null {
  const result = redactSensitive(decodeSafely(text));
  if (result.emails + result.phones === 0) return null;
  return { source, redacted: result.text.slice(0, 120), emails: result.emails, phones: result.phones };
}

function hitEvidence(hits: readonly Hit[]): FindingEvidence[] {
  return hits.slice(0, 3).flatMap((hit) => [
    textEvidence('Source', hit.source),
    textEvidence('Redacted value', hit.redacted),
  ]);
}

const sum = (hits: readonly Hit[], key: 'emails' | 'phones'): number => hits.reduce((total, hit) => total + hit[key], 0);

/**
 * Rule 16: personal information in tracking payloads (redacted).
 * High only for values in an actual outgoing payload: a request to a known tracking endpoint or a
 * dataLayer/gtag event parameter. Values found only in inline script source (for example a
 * WhatsApp button number in page config) are not payloads: they are reported as Low, for review.
 */
export const piiInPayloadsRule: AuditRule = {
  id: 'tracking.potential-pii',
  title: 'Potential personal information in tracking payloads',
  description: 'Outgoing tracking requests or dataLayer/gtag events contain values that look like emails or phone numbers.',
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
      const outgoing: Hit[] = [];
      for (const sample of (page.payloadSamples ?? []).slice(0, 10)) {
        const hit = scan('dataLayer / gtag event parameters', sample);
        if (hit) outgoing.push(hit);
      }
      for (const request of (page.requests ?? []).filter(isTrackingRequest).slice(0, 20)) {
        const hit = scan(`Request ${requestSource(request.url)}`, request.url);
        if (hit) outgoing.push(hit);
      }
      if (outgoing.length > 0) {
        const emails = sum(outgoing, 'emails');
        const phones = sum(outgoing, 'phones');
        findings.push({
          title: 'Personal information sent to tracking endpoints',
          description: `${page.url} sends ${emails} email-like and ${phones} phone-like value(s) in outgoing tracking payloads. Values are redacted in this report.`,
          classification: 'heuristic',
          confidence: 'medium',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Email-like values', String(emails)),
            metricEvidence('Phone-like values', String(phones)),
            ...hitEvidence(outgoing),
            textEvidence('Note', 'Sensitive values are redacted before reporting.'),
          ],
          recommendation: `Review what the tracking configuration sends and remove unnecessary personal data. ${MANUAL_NOTE}`,
          metadata: { ...trackingStateMetadata('manual-review'), piiSource: 'outgoing' },
        });
        continue;
      }

      const inScript: Hit[] = [];
      for (const sample of (page.scriptSamples ?? []).slice(0, 10)) {
        const hit = scan(sample.source, sample.text);
        if (hit) inScript.push(hit);
      }
      if (inScript.length === 0) {
        continue;
      }
      const phones = sum(inScript, 'phones');
      const emails = sum(inScript, 'emails');
      findings.push({
        title: phones > 0 ? 'Phone number found in script near tracking code' : 'Email address found in script near tracking code',
        description: `${page.url} has ${phones} phone-like and ${emails} email-like value(s) in inline script source next to tracking code. No outgoing tracking payload containing them was observed.`,
        severity: 'low',
        classification: 'heuristic',
        confidence: 'low',
        key: `${page.url}#script`,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          metricEvidence('Email-like values', String(emails)),
          metricEvidence('Phone-like values', String(phones)),
          ...hitEvidence(inScript),
          textEvidence('Note', 'Found in script source only, not in a tracking request. Values are redacted.'),
        ],
        recommendation: `Check that this value is not pushed into dataLayer or tracking events. ${MANUAL_NOTE}`,
        metadata: { ...trackingStateMetadata('manual-review'), piiSource: 'script' },
      });
    }
    return findings;
  },
};
