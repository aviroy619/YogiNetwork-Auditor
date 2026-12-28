import type { PageLink } from './types.js';
import { normalizeWhitespace } from './normalize.js';

/** Parses absolute or relative hrefs without throwing. */
export function parseHref(href: string): URL | undefined {
  const trimmed = normalizeWhitespace(href);
  if (trimmed === '') {
    return undefined;
  }
  const candidate = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  try {
    return new URL(candidate, 'https://relative.invalid');
  } catch {
    return undefined;
  }
}

const CONTACT_PATH = /\/(contact|contact-us|contactus|contacts|kontakt|contacto|contatti|contato|yhteystiedot|contactez-nous)(\/|$|\.)/i;
const CONTACT_TEXT = /\b(contact|kontakt|contacto|contatti|contato|reach us|get in touch)\b/i;

export function isContactUrl(url: string): boolean {
  const parsed = parseHref(url);
  return parsed !== undefined && CONTACT_PATH.test(parsed.pathname);
}

export function isContactLink(link: PageLink): boolean {
  return isContactUrl(link.href) || CONTACT_TEXT.test(link.text ?? '');
}

export function isTelLink(href: string): boolean {
  return normalizeWhitespace(href).toLowerCase().startsWith('tel:');
}

/** Returns the raw number payload of a tel: href ("tel:+1 555 0100;ext=2" -> "+1 555 0100"). */
export function parseTelHref(href: string): string {
  const payload = normalizeWhitespace(href).slice(4);
  const withoutExtension = payload.split(';')[0] ?? '';
  try {
    return decodeURIComponent(withoutExtension);
  } catch {
    return withoutExtension;
  }
}

const MAPS_HOSTS = [
  'maps.google.com',
  'maps.google.co.uk',
  'maps.google.ca',
  'maps.google.de',
  'maps.google.fr',
  'maps.google.es',
  'maps.google.co.in',
  'goo.gl',
  'maps.app.goo.gl',
  'maps.apple.com',
  'openstreetmap.org',
  'bing.com',
];

const MAPS_TEXT = /\b(directions|find us|get directions|google maps|map|location)\b/i;

export function isMapsLink(link: PageLink): boolean {
  const parsed = parseHref(link.href);
  if (parsed !== undefined) {
    if (parsed.protocol === 'geo:') {
      return true;
    }
    const host = parsed.hostname.toLowerCase();
    const isGoogleMaps = host.includes('google.') && parsed.pathname.startsWith('/maps');
    if (isGoogleMaps) {
      return true;
    }
    if (MAPS_HOSTS.some((candidate) => host === candidate || host.endsWith(`.${candidate}`))) {
      if (host === 'bing.com' || host.endsWith('.bing.com')) {
        return parsed.pathname.toLowerCase().startsWith('/maps');
      }
      return true;
    }
  }
  return MAPS_TEXT.test(link.text ?? '');
}

export type WhatsappCheck =
  | { kind: 'not-whatsapp' }
  | { kind: 'valid'; number: string }
  | { kind: 'invalid'; reason: string };

const WHATSAPP_NUMBER = /^\d{7,15}$/;

/** Validates wa.me / api.whatsapp.com / whatsapp: links. */
export function parseWhatsappLink(href: string): WhatsappCheck {
  const trimmed = normalizeWhitespace(href);
  const lower = trimmed.toLowerCase();

  if (lower.startsWith('whatsapp:')) {
    const queryStart = trimmed.indexOf('?');
    const query = queryStart >= 0 ? trimmed.slice(queryStart + 1) : '';
    const phone = new URLSearchParams(query).get('phone') ?? '';
    const digits = phone.replace(/\D/g, '');
    if (digits === '') {
      return { kind: 'invalid', reason: 'WhatsApp link has no phone number.' };
    }
    if (!WHATSAPP_NUMBER.test(digits)) {
      return { kind: 'invalid', reason: `WhatsApp number "${phone}" is not a valid international number.` };
    }
    return { kind: 'valid', number: digits };
  }

  const parsed = parseHref(trimmed);
  if (parsed === undefined) {
    return { kind: 'not-whatsapp' };
  }
  const host = parsed.hostname.toLowerCase();

  if (host === 'wa.me' || host.endsWith('.wa.me')) {
    const digits = parsed.pathname.replace(/\D/g, '');
    if (digits === '') {
      return { kind: 'invalid', reason: 'wa.me link has no phone number.' };
    }
    if (!WHATSAPP_NUMBER.test(digits)) {
      return { kind: 'invalid', reason: `wa.me number "${digits}" is not a valid international number.` };
    }
    return { kind: 'valid', number: digits };
  }

  if (host === 'api.whatsapp.com' || host.endsWith('.api.whatsapp.com')) {
    const phone = parsed.searchParams.get('phone') ?? '';
    const digits = phone.replace(/\D/g, '');
    if (digits === '') {
      return { kind: 'invalid', reason: 'api.whatsapp.com link has no phone parameter.' };
    }
    if (!WHATSAPP_NUMBER.test(digits)) {
      return { kind: 'invalid', reason: `WhatsApp number "${phone}" is not a valid international number.` };
    }
    return { kind: 'valid', number: digits };
  }

  if (host.endsWith('whatsapp.com')) {
    return { kind: 'invalid', reason: 'WhatsApp link does not point to a chat endpoint (wa.me or api.whatsapp.com/send).' };
  }

  return { kind: 'not-whatsapp' };
}
