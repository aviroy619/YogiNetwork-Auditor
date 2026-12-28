import type { AuditReport, AuditRule, Finding } from '@yoginetwork/contracts';
import { AuditEngine } from '@yoginetwork/core';
import type {
  PageTrackingEvidence,
  TrackingData,
  TrackingTagEvidence,
} from '../src/index.js';

export function tag(overrides: Partial<TrackingTagEvidence> = {}): TrackingTagEvidence {
  return {
    provider: 'ga4',
    identifier: 'G-ABC123XYZ',
    detection: 'script',
    state: 'firing',
    selector: 'script[src*="gtag/js"]',
    ...overrides,
  };
}

export function makePage(overrides: Partial<PageTrackingEvidence> = {}): PageTrackingEvidence {
  return {
    url: 'https://acme.example/',
    tags: [tag()],
    requests: [
      {
        provider: 'ga4',
        url: 'https://www.google-analytics.com/g/collect?v=2&tid=G-ABC123XYZ',
        statusCode: 204,
        resourceType: 'beacon',
        events: ['page_view'],
        consentGranted: true,
        thirdParty: true,
      },
    ],
    consent: {
      detected: true,
      recorded: 'granted',
      gatingObserved: false,
      beforeConsentRequests: 0,
      requestsWhileDenied: 0,
    },
    payloadSamples: [],
    pageviewCount: 1,
    conversionEvents: [],
    serverSide: false,
    ...overrides,
  };
}

export function makeData(overrides: Partial<TrackingData> = {}): TrackingData {
  return { pages: [makePage()], expectations: null, ...overrides };
}

export async function runRule(rule: AuditRule, data: TrackingData): Promise<AuditReport> {
  const engine = new AuditEngine();
  engine.register(rule);
  return engine.run({ target: { url: 'https://acme.example/' }, data: { tracking: data } });
}

export async function findingsFor(rule: AuditRule, data: TrackingData): Promise<Finding[]> {
  return (await runRule(rule, data)).findings;
}

export const pageOnly = (overrides: Partial<PageTrackingEvidence> = {}) =>
  makeData({ pages: [makePage(overrides)] });
