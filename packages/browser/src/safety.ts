import { checkDestination, nodeDnsLookup } from '@yoginetwork/crawler';
import type { DnsLookup } from '@yoginetwork/crawler';

export interface DestinationDecision {
  allowed: boolean;
  reason?: 'private-address' | 'dns-error' | 'invalid-url' | 'unsafe-protocol';
}

export interface DestinationGateOptions {
  allowPrivateAddresses?: boolean;
  dnsLookup?: DnsLookup;
}

/**
 * Blocks private/loopback destinations and unsafe protocols by default.
 * Results are cached per hostname so request interception stays cheap.
 */
export class DestinationGate {
  private readonly allowPrivate: boolean;
  private readonly lookup: DnsLookup;
  private readonly cache = new Map<string, Promise<DestinationDecision>>();

  constructor(options: DestinationGateOptions = {}) {
    this.allowPrivate = options.allowPrivateAddresses === true;
    this.lookup = options.dnsLookup ?? nodeDnsLookup;
  }

  async check(url: string): Promise<DestinationDecision> {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return { allowed: false, reason: 'invalid-url' };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { allowed: false, reason: 'unsafe-protocol' };
    }
    if (this.allowPrivate) {
      return { allowed: true };
    }
    const hostname = parsed.hostname.toLowerCase();
    const cached = this.cache.get(hostname);
    if (cached !== undefined) {
      return cached;
    }
    const pending = checkDestination(url, this.lookup).then((result) => result.blocked
      ? { allowed: false, reason: result.reason ?? 'private-address' }
      : { allowed: true });
    this.cache.set(hostname, pending);
    return pending;
  }
}

/** data:/blob: subresources are local and safe; other protocols are not navigated. */
export function isLocalResourceUrl(url: string): boolean {
  return url.startsWith('data:') || url.startsWith('blob:');
}

export function isHttpUrl(url: string): boolean {
  return url.startsWith('http://') || url.startsWith('https://');
}
