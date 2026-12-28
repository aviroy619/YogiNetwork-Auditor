import type {
  ConversionPage,
  CtaEvidence,
  FormFieldEvidence,
  LinkEvidence,
  Rect,
  ViewportEvidence,
  ViewportName,
} from './types.js';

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

export function parseHref(href: string, base?: string): URL | undefined {
  const trimmed = href.trim();
  if (trimmed === '') {
    return undefined;
  }
  try {
    return new URL(trimmed.startsWith('//') ? `https:${trimmed}` : trimmed, base ?? 'https://relative.invalid');
  } catch {
    return undefined;
  }
}

/** Placeholder destinations that do not navigate anywhere useful. */
export function isPlaceholderHref(href: string | null | undefined): boolean {
  if (href === null || href === undefined) {
    return true;
  }
  const normalized = href.trim().toLowerCase();
  return (
    normalized === '' ||
    normalized === '#' ||
    normalized === 'javascript:void(0)' ||
    normalized === 'javascript:;' ||
    normalized.startsWith('javascript:')
  );
}

export function isTelHref(href: string | null | undefined): boolean {
  return (href ?? '').trim().toLowerCase().startsWith('tel:');
}

export function isMailtoHref(href: string | null | undefined): boolean {
  return (href ?? '').trim().toLowerCase().startsWith('mailto:');
}

const CONTACT_TEXT = /\b(contact|kontakt|contacto|contatti|contato|reach us|get in touch)\b/i;
const CONTACT_PATH = /\/(contact|contact-us|contactus|contacts|kontakt|contacto|contatti|contato|yhteystiedot|contactez-nous)(\/|$|\.)/i;

export function isContactLink(link: LinkEvidence): boolean {
  const href = link.href ?? '';
  const parsed = parseHref(href);
  if (parsed !== undefined && CONTACT_PATH.test(parsed.pathname)) {
    return true;
  }
  return CONTACT_TEXT.test(link.text ?? '');
}

const PRIVACY_TEXT = /\b(privacy|datenschutz|confidentialite|privacidad|privacybeleid|privacy-policy)\b/i;
const PRIVACY_PATH = /\/(privacy|privacy-policy|datenschutz|confidentialite|privacidad|privacybeleid)(\/|$|\.)/i;

export function isPrivacyLink(link: LinkEvidence): boolean {
  const parsed = parseHref(link.href ?? '');
  if (parsed !== undefined && PRIVACY_PATH.test(parsed.pathname)) {
    return true;
  }
  return PRIVACY_TEXT.test(link.text ?? '');
}

/**
 * True when the field collects personal data.
 * Explicit collector flags win; otherwise only unambiguous input types are used.
 */
export function collectsPersonalData(field: FormFieldEvidence): boolean {
  if (field.collectsPersonalData === true) {
    return true;
  }
  if (field.collectsPersonalData === false) {
    return false;
  }
  const type = (field.type ?? '').trim().toLowerCase();
  return type === 'email' || type === 'tel' || type === 'password';
}

export function findViewport(
  page: ConversionPage,
  name: ViewportName,
): ViewportEvidence | undefined {
  return page.viewports?.find((viewport) => viewport.name === name);
}

export function isRendered(element: { visible?: boolean | null }): boolean {
  return element.visible !== false;
}

export function intersectionArea(a: Rect, b: Rect): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return width > 0 && height > 0 ? width * height : 0;
}

/** Overlap relative to the smaller element: 0 = no overlap, 1 = fully covered. */
export function overlapRatio(a: Rect, b: Rect): number {
  const intersection = intersectionArea(a, b);
  const smaller = Math.min(a.width * a.height, b.width * b.height);
  return smaller <= 0 ? 0 : intersection / smaller;
}

export function ctaLabel(cta: CtaEvidence, index: number): string {
  const text = cta.text?.trim();
  if (text !== undefined && text !== '') {
    return text;
  }
  const selector = cta.selector?.trim();
  return selector !== undefined && selector !== '' ? selector : `CTA #${index + 1}`;
}

export function linkLabel(link: LinkEvidence): string {
  const text = link.text?.trim();
  if (text !== undefined && text !== '') {
    return text;
  }
  return link.href?.trim() || '(no href)';
}

function pageKey(url: string): string {
  const parsed = parseHref(url);
  if (parsed === undefined) {
    return normalizeText(url);
  }
  const path = parsed.pathname.toLowerCase().replace(/\/+$/, '');
  return `${parsed.origin.toLowerCase()}${path}`;
}

/** Compares two URLs ignoring trailing slashes and casing. */
export function isSamePage(a: string, b: string): boolean {
  return pageKey(a) === pageKey(b);
}

/** Resolves a link href against a page URL and compares it with a target URL. */
export function linksTo(href: string | null | undefined, pageUrl: string, targetUrl: string): boolean {
  if (href === null || href === undefined) {
    return false;
  }
  const resolved = parseHref(href, pageUrl);
  if (resolved === undefined) {
    return false;
  }
  return isSamePage(resolved.toString(), targetUrl);
}
