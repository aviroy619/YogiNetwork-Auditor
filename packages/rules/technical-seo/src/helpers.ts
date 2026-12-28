import type { RobotsEvidence, TechnicalSeoPage } from './types.js';

const WHITESPACE = /\s+/g;

export function isBlank(value: string | null | undefined): boolean {
  return value === null || value === undefined || value.trim() === '';
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(WHITESPACE, ' ')
    .trim();
}

export function parseUrl(value: string, base?: string): URL | undefined {
  const trimmed = value.trim();
  if (trimmed === '') {
    return undefined;
  }
  try {
    return new URL(trimmed, base ?? 'https://relative.invalid');
  } catch {
    return undefined;
  }
}

/** Stable comparable key for a URL: origin + path without trailing slash. */
export function urlKey(value: string): string {
  const parsed = parseUrl(value);
  if (parsed === undefined) {
    return normalizeText(value);
  }
  const path = parsed.pathname.replace(/\/+$/, '').toLowerCase();
  return `${parsed.protocol}//${parsed.host}${path}`;
}

export function isSameUrl(a: string, b: string): boolean {
  return urlKey(a) === urlKey(b);
}

/** Final URL of the audited page (after redirects), falling back to the requested URL. */
export function pageUrl(page: TechnicalSeoPage): string {
  return page.finalUrl ?? page.url;
}

export function isHttpsUrl(value: string): boolean {
  return parseUrl(value)?.protocol === 'https:';
}

export function isHttpUrl(value: string): boolean {
  return parseUrl(value)?.protocol === 'http:';
}

/** Effective noindex state: true / false / undefined when not collected. */
export function isNoindex(robots: RobotsEvidence | null | undefined): boolean | undefined {
  if (robots === undefined || robots === null) {
    return undefined;
  }
  if (robots.index === false || robots.noindex === true) {
    return true;
  }
  if (robots.index === true || robots.noindex === false) {
    return false;
  }
  return undefined;
}

/**
 * True when the page itself may appear in the index:
 * 200 status, no noindex and a canonical pointing to itself (or no canonical).
 * Returns undefined when the evidence is incomplete.
 */
export function isIndexablePage(page: TechnicalSeoPage): boolean | undefined {
  if (page.statusCode === undefined || page.statusCode === null) {
    return undefined;
  }
  if (page.statusCode !== 200) {
    return false;
  }
  const noindex = isNoindex(page.robots);
  if (noindex === undefined) {
    return undefined;
  }
  if (noindex) {
    return false;
  }
  if (page.canonical === undefined) {
    return undefined;
  }
  if (page.canonical === null) {
    return true;
  }
  if (isBlank(page.canonical)) {
    return undefined;
  }
  return isSameUrl(page.canonical, pageUrl(page));
}

export interface ValueGroup {
  key: string;
  value: string;
  pages: TechnicalSeoPage[];
}

/** Groups pages by a normalized field value; undefined/null/blank values are skipped. */
export function groupByValue(
  pages: readonly TechnicalSeoPage[],
  read: (page: TechnicalSeoPage) => string | null | undefined,
  normalize: (value: string) => string = normalizeText,
): ValueGroup[] {
  const groups = new Map<string, ValueGroup>();
  for (const page of pages) {
    const raw = read(page);
    if (raw === undefined || raw === null || isBlank(raw)) {
      continue;
    }
    const key = normalize(raw);
    if (key === '') {
      continue;
    }
    const existing = groups.get(key);
    if (existing === undefined) {
      groups.set(key, { key, value: raw, pages: [page] });
    } else {
      existing.pages.push(page);
    }
  }
  return [...groups.values()];
}

/** Splits into trailing-slash variants: /a and /a/ share a key. */
export function trailingSlashKey(value: string): string {
  return urlKey(value);
}
