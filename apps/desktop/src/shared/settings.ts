import { CATEGORIES, type AuditCategory, type AuditSettings } from './types.js';

export const MAX_PAGES = 1000;

/** Turns what someone typed into a web address, or explains what is wrong with it. */
export function normalizeUrl(input: string): string {
  const text = input.trim();
  if (text === '') throw new Error('Enter a website address, such as example.com.');
  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new Error(`"${text}" is not a website address. Try something like example.com.`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http and https addresses can be audited.');
  }
  if (!url.hostname.includes('.')) {
    throw new Error(`"${text}" is not a website address. Try something like example.com.`);
  }
  url.username = '';
  url.password = '';
  url.hash = '';
  return url.toString();
}

/** Checks settings that arrive from the window before they are used. */
export function parseSettings(value: unknown): AuditSettings {
  const input = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof AuditSettings, unknown>>;
  const url = normalizeUrl(typeof input.url === 'string' ? input.url : '');
  const scope = input.scope === 'page' ? 'page' : 'site';
  const maxPages = Number(input.maxPages);
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > MAX_PAGES) {
    throw new Error(`Choose between 1 and ${MAX_PAGES} pages.`);
  }
  const requested = Array.isArray(input.categories) ? input.categories : [];
  const categories = CATEGORIES.map((category) => category.id).filter((id) => requested.includes(id));
  if (categories.length === 0) throw new Error('Choose at least one area to check.');
  const browser = input.browser === true;
  if (!browser && categories.length === 1 && categories[0] === 'accessibility') {
    throw new Error('Accessibility needs browser checks. Turn them on, or choose another area.');
  }
  return { url, scope, maxPages, categories: categories as AuditCategory[], browser };
}
