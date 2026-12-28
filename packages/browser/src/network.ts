import type { NetworkObservation } from '@yoginetwork/rules-tracking';
import type { BrowserNetworkEvidence } from './types.js';
import { redactNetworkUrl } from './redact.js';

export interface NetworkRequestInput {
  url: string;
  method: string;
  resourceType: string;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Provider attribution from the request URL only; no guessed identifiers. */
export function providerFromUrl(url: string): string | null {
  const host = hostOf(url);
  if (host === null) {
    return null;
  }
  const path = (() => {
    try {
      return new URL(url).pathname.toLowerCase();
    } catch {
      return '';
    }
  })();
  if (host.endsWith('googletagmanager.com')) {
    return path.includes('gtm.js') ? 'gtm' : 'ga4';
  }
  if (host.endsWith('google-analytics.com') || host.endsWith('analytics.google.com')) {
    return 'ga4';
  }
  if (host.endsWith('googlesyndication.com') || host.endsWith('googleadservices.com') || host.endsWith('doubleclick.net')) {
    return 'google-ads';
  }
  if (host.endsWith('facebook.net') || host.endsWith('facebook.com')) {
    return 'meta-pixel';
  }
  if (host.endsWith('clarity.ms')) {
    return 'clarity';
  }
  if (host.endsWith('bat.bing.com')) {
    return 'microsoft-uet';
  }
  if (host.endsWith('licdn.com') || host.endsWith('linkedin.com')) {
    return 'linkedin-insight';
  }
  if (host.endsWith('analytics.tiktok.com')) {
    return 'tiktok-pixel';
  }
  return null;
}

export function networkResourceType(value: string): NetworkObservation['resourceType'] {
  const normalized = value.toLowerCase();
  if (normalized === 'script') return 'script';
  if (normalized === 'image') return 'image';
  if (normalized === 'xhr' || normalized === 'fetch') return 'xhr';
  if (normalized === 'ping' || normalized === 'beacon') return 'beacon';
  return 'other';
}

/**
 * Records passive network activity for one browser context.
 * Only redacted URLs, method, resource type, status and failure are retained.
 */
export class BrowserNetworkRecorder {
  private readonly pageHostname: string;
  private readonly maxEvents: number;
  private readonly observations = new Map<string, NetworkObservation>();
  private readonly order: string[] = [];
  private readonly blockedKeys = new Set<string>();
  private failedCount = 0;
  private blockedCount = 0;
  private truncated = false;

  constructor(pageUrl: string, maxEvents = 500) {
    this.pageHostname = hostOf(pageUrl) ?? '';
    this.maxEvents = Math.max(1, maxEvents);
  }

  private key(url: string, method: string): string {
    return `${method.toUpperCase()} ${redactNetworkUrl(url)}`;
  }

  onRequest(input: NetworkRequestInput): void {
    const key = this.key(input.url, input.method);
    if (this.observations.has(key)) {
      return;
    }
    if (this.order.length >= this.maxEvents) {
      this.truncated = true;
      return;
    }
    this.order.push(key);
    this.observations.set(key, {
      url: redactNetworkUrl(input.url),
      provider: providerFromUrl(input.url),
      statusCode: null,
      failed: false,
      resourceType: networkResourceType(input.resourceType),
      events: null,
      consentGranted: null,
      thirdParty: hostOf(input.url) !== null && hostOf(input.url) !== this.pageHostname,
      method: input.method.toUpperCase(),
    });
  }

  onResponse(url: string, method: string, statusCode: number): void {
    const observation = this.observations.get(this.key(url, method));
    if (observation !== undefined) {
      observation.statusCode = statusCode;
    }
  }

  onFailure(url: string, method: string): void {
    const key = this.key(url, method);
    if (this.blockedKeys.has(key)) {
      return;
    }
    const observation = this.observations.get(key);
    if (observation === undefined) {
      return;
    }
    if (observation.failed !== true) {
      observation.failed = true;
      this.failedCount += 1;
    }
  }

  onBlocked(url: string, method: string): void {
    this.blockedCount += 1;
    this.blockedKeys.add(this.key(url, method));
  }

  snapshot(capturedAt: string): BrowserNetworkEvidence {
    return {
      observations: [...this.observations.values()],
      failedCount: this.failedCount,
      blockedCount: this.blockedCount,
      requestsTruncated: this.truncated,
      capturedAt,
    };
  }
}
