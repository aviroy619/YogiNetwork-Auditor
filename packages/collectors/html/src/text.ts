import type { PageLink } from '@yoginetwork/rules-local-seo';

const WHITESPACE = /\s+/g;

export function normalizeWhitespace(value: string): string {
  return value.replace(WHITESPACE, ' ').trim();
}

export function isBlank(value: string | null | undefined): boolean {
  return value === null || value === undefined || normalizeWhitespace(value) === '';
}

/** Lowercase, accent-free, punctuation-free comparison value. */
export function normalizeComparable(value: string): string {
  return normalizeWhitespace(
    value
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' '),
  );
}

export function countWords(text: string): number {
  const matches = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu);
  return matches === null ? 0 : matches.length;
}

/**
 * Deterministic 64-bit FNV-1a fingerprint rendered as hex.
 * Non-cryptographic: used only for exact duplicate signatures.
 */
export function fingerprint(text: string): string {
  const normalized = normalizeWhitespace(text).toLowerCase();
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let index = 0; index < normalized.length; index += 1) {
    hash ^= BigInt(normalized.charCodeAt(index));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

export function resolveUrl(href: string, base: string | null | undefined): URL | undefined {
  const trimmed = href.trim();
  if (trimmed === '') {
    return undefined;
  }
  const prepared = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  try {
    return new URL(prepared, base ?? undefined);
  } catch {
    return undefined;
  }
}

export function originKey(value: string): string | null {
  const parsed = resolveUrl(value, undefined);
  return parsed?.origin.toLowerCase() ?? null;
}

export function isThirdParty(url: string, pageOrigin: string): boolean {
  const origin = originKey(url);
  return origin !== null && origin !== pageOrigin;
}

export function splitList(value: string | null | undefined): string[] {
  if (value === null || value === undefined) {
    return [];
  }
  return value
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry !== '');
}

const WHATSAPP_HOSTS = new Set(['wa.me', 'api.whatsapp.com']);
const MAPS_HOST_PATTERN = /(^|\.)((google\.[a-z.]+)|maps\.apple\.com|openstreetmap\.org|bing\.com|goo\.gl|maps\.app\.goo\.gl)$/i;

export function isWhatsappHref(href: string): boolean {
  const lower = href.trim().toLowerCase();
  if (lower.startsWith('whatsapp:')) {
    return true;
  }
  const parsed = resolveUrl(href, 'https://relative.invalid');
  if (parsed === undefined) {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  return WHATSAPP_HOSTS.has(host) || host.endsWith('.wa.me') || host.endsWith('.api.whatsapp.com');
}

export function isMapsHref(href: string): boolean {
  const parsed = resolveUrl(href, 'https://relative.invalid');
  if (parsed === undefined) {
    return false;
  }
  if (parsed.protocol === 'geo:') {
    return true;
  }
  const host = parsed.hostname.toLowerCase();
  if (host.includes('google.') && parsed.pathname.startsWith('/maps')) {
    return true;
  }
  return MAPS_HOST_PATTERN.test(host);
}

const CONTACT_PATH_PATTERN = /(contact|kontakt|contacto|contatti|contato|yhteystiedot|contactez-nous)/i;

export function isContactUrl(url: string): boolean {
  const parsed = resolveUrl(url, 'https://relative.invalid');
  return parsed !== undefined && CONTACT_PATH_PATTERN.test(parsed.pathname);
}

export function toPageLink(href: string, text: string): PageLink {
  return { href, text };
}

/** Builds a stable, human-readable CSS-ish selector from tag/id/class. */
export function describeSelector(tagName: string, id: string | null, className: string | null): string {
  const tag = tagName.toLowerCase();
  if (id !== null && id.trim() !== '') {
    return `${tag}#${id.trim()}`;
  }
  const classes = (className ?? '')
    .split(/\s+/)
    .map((entry) => entry.trim())
    .filter((entry) => /^[A-Za-z_-][A-Za-z0-9_-]*$/.test(entry))
    .slice(0, 2);
  return classes.length > 0 ? `${tag}.${classes.join('.')}` : tag;
}

export function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed === '' || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}
