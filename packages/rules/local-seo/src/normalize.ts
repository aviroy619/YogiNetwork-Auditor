import type { BusinessAddress } from './types.js';

const WHITESPACE = /\s+/g;

export function normalizeWhitespace(value: string): string {
  return value.replace(WHITESPACE, ' ').trim();
}

/** Lowercase, accent-free, punctuation-free representation used for comparisons. */
export function normalizeText(value: string): string {
  return normalizeWhitespace(
    value
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' '),
  );
}

export function isBlank(value: string | null | undefined): boolean {
  return value === null || value === undefined || normalizeWhitespace(value) === '';
}

const LEGAL_SUFFIXES = new Set([
  'inc', 'llc', 'ltd', 'limited', 'corp', 'corporation', 'co', 'company',
  'gmbh', 'plc', 'pvt', 'private', 'sa', 'srl', 'bv', 'nv', 'ag', 'pty',
]);

/** Removes trailing legal suffixes so "Acme Inc." and "Acme" compare equal. */
export function stripLegalSuffix(value: string): string {
  const tokens = normalizeText(value).split(' ').filter(Boolean);
  while (tokens.length > 1 && LEGAL_SUFFIXES.has(tokens[tokens.length - 1] ?? '')) {
    tokens.pop();
  }
  return tokens.join(' ');
}

export interface NormalizedPhone {
  raw: string;
  digits: string;
  /** Present only when the source carried an international prefix. */
  e164: string | null;
  /** Comparable part: last 10 digits (national significant number heuristics). */
  significant: string;
}

/** Parses a phone number from text or a tel: payload. Returns undefined when unusable. */
export function normalizePhone(raw: string): NormalizedPhone | undefined {
  const trimmed = normalizeWhitespace(raw);
  if (trimmed === '') {
    return undefined;
  }
  const hasPrefix = trimmed.startsWith('+') || trimmed.startsWith('00');
  const digits = trimmed.replace(/\D/g, '').replace(/^00/, '');
  if (digits.length < 7 || digits.length > 15) {
    return undefined;
  }
  return {
    raw: trimmed,
    digits,
    e164: hasPrefix ? `+${digits}` : null,
    significant: digits.length > 10 ? digits.slice(-10) : digits,
  };
}

/** Comparable key for a phone number, undefined when it cannot be parsed. */
export function phoneKey(raw: string): string | undefined {
  return normalizePhone(raw)?.significant;
}

const ADDRESS_ABBREVIATIONS: Readonly<Record<string, string>> = {
  st: 'street',
  str: 'street',
  rd: 'road',
  ave: 'avenue',
  av: 'avenue',
  blvd: 'boulevard',
  ln: 'lane',
  dr: 'drive',
  ct: 'court',
  pl: 'place',
  sq: 'square',
  hwy: 'highway',
  pkwy: 'parkway',
  apt: 'apartment',
  ste: 'suite',
  fl: 'floor',
};

export function formatAddress(input: BusinessAddress): string {
  const parts = [
    input.streetAddress,
    input.addressLocality,
    input.addressRegion,
    input.postalCode,
    input.addressCountry,
  ];
  const formatted = parts
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(', ');
  return formatted !== '' ? formatted : normalizeWhitespace(input.raw ?? '');
}

/** Display form of an address value (string, structured or empty). */
export function formatAddressValue(
  input: BusinessAddress | string | null | undefined,
): string {
  if (input === null || input === undefined) {
    return '';
  }
  return typeof input === 'string' ? normalizeWhitespace(input) : formatAddress(input);
}

export function normalizeAddress(
  input: BusinessAddress | string | null | undefined,
): string {
  if (input === null || input === undefined) {
    return '';
  }
  const formatted = typeof input === 'string' ? input : formatAddress(input);
  if (formatted === '') {
    return '';
  }
  return normalizeText(formatted)
    .split(' ')
    .filter(Boolean)
    .map((token) => ADDRESS_ABBREVIATIONS[token] ?? token)
    .join(' ')
    .replace(/\bunited states of america\b|\bunited states\b|\busa\b/g, 'us')
    .replace(/\bunited kingdom\b|\bgreat britain\b/g, 'uk');
}
