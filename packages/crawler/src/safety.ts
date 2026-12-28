import { isIP } from 'node:net';
import type { DnsLookup } from './types.js';

function parseIpv4(address: string): number[] | undefined {
  const parts = address.split('.').map((part) => Number.parseInt(part, 10));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return undefined;
  }
  return parts;
}

export function isBlockedIpv4(address: string): boolean {
  const octets = parseIpv4(address);
  if (octets === undefined) {
    return false;
  }
  const [a = 0, b = 0] = octets;
  return a === 0
    || a === 10
    || a === 127
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168);
}

export function isBlockedAddress(address: string): boolean {
  const normalized = address.trim().toLowerCase();
  const family = isIP(normalized);
  if (family === 4) {
    return isBlockedIpv4(normalized);
  }
  if (family !== 6) {
    return false;
  }
  if (normalized === '::' || normalized === '::1') {
    return true;
  }
  if (normalized.startsWith('::ffff:')) {
    return isBlockedIpv4(normalized.slice('::ffff:'.length));
  }
  return normalized.startsWith('fc')
    || normalized.startsWith('fd')
    || normalized.startsWith('fe80')
    || normalized.startsWith('fec0');
}

export interface DestinationCheck {
  blocked: boolean;
  reason?: 'private-address' | 'dns-error' | 'invalid-url';
  addresses: readonly string[];
}

/** Resolves a URL host and rejects private/loopback/link-local destinations. */
export async function checkDestination(url: string, lookup: DnsLookup): Promise<DestinationCheck> {
  let hostname: string;
  try {
    hostname = new URL(url).hostname.replace(/^\[|\]$/g, '');
  } catch {
    return { blocked: true, reason: 'invalid-url', addresses: [] };
  }
  if (isIP(hostname) !== 0) {
    return { blocked: isBlockedAddress(hostname), reason: 'private-address', addresses: [hostname] };
  }
  let addresses: readonly string[];
  try {
    addresses = await lookup(hostname);
  } catch {
    return { blocked: true, reason: 'dns-error', addresses: [] };
  }
  if (addresses.length === 0) {
    return { blocked: true, reason: 'dns-error', addresses: [] };
  }
  return addresses.some((address) => isBlockedAddress(address))
    ? { blocked: true, reason: 'private-address', addresses }
    : { blocked: false, addresses };
}
