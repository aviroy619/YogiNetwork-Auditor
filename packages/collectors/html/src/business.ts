import type { CheerioAPI } from 'cheerio';
import type { SchemaEntity } from '@yoginetwork/rules-schema';
import {
  extractLocalBusinessNodes,
  isMapsLink,
  isTelLink,
  parseWhatsappLink,
  readAddress,
  readName,
  readOpeningHours,
  readTelephones,
  type BusinessAddress,
  type OpeningHoursPeriod,
  type StructuredDataNode,
} from '@yoginetwork/rules-local-seo';
import type { BusinessEvidence, ExtractedLinkEvidence, ValueWithSource } from './types.js';
import { normalizeWhitespace, uniqueStrings } from './text.js';

const PHONE_PATTERN = /\+?\d[\d\s().-]{5,}\d/g;
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

function usablePhone(value: string): boolean {
  const count = value.replace(/\D/g, '').length;
  return count >= 7 && count <= 15;
}

function businessEntities(entities: readonly SchemaEntity[]): SchemaEntity[] {
  return entities.filter((entity) =>
    (entity.types ?? []).some((type) => /(business|store|restaurant)$/i.test(type) || /^Organization$/i.test(type)),
  );
}

function entityRecord(entity: SchemaEntity): StructuredDataNode {
  return {
    '@type': entity.types ?? [],
    ...(entity.properties ?? {}),
  };
}

/** Collects visible and structured business information without inventing missing values. */
export function extractBusiness(
  $: CheerioAPI,
  options: {
    jsonLdBlocks: readonly unknown[];
    entities: readonly SchemaEntity[];
    links: readonly ExtractedLinkEvidence[];
    mainText: string;
  },
): BusinessEvidence {
  const jsonNodes = extractLocalBusinessNodes(options.jsonLdBlocks);
  const microNodes = businessEntities(options.entities).map(entityRecord);
  const nodes = [...jsonNodes, ...microNodes];
  const addressTag = $('address').first().text();

  let name: ValueWithSource<string> | null = null;
  const siteName = $('meta[property="og:site_name"]').first().attr('content');
  if (siteName !== undefined && normalizeWhitespace(siteName) !== '') {
    name = { value: normalizeWhitespace(siteName), source: 'html', confidence: 'medium' };
  }
  if (name === null) {
    const itempropName = $('[itemprop="name"]').first().text();
    if (normalizeWhitespace(itempropName) !== '') {
      name = { value: normalizeWhitespace(itempropName), source: 'microdata', confidence: 'high' };
    }
  }
  if (name === null) {
    for (const node of nodes) {
      const value = readName(node);
      if (value !== undefined) {
        name = { value, source: 'json-ld', confidence: 'high' };
        break;
      }
    }
  }

  let address: ValueWithSource<BusinessAddress | string> | null = null;
  for (const node of nodes) {
    const value = readAddress(node);
    if (value !== undefined) {
      address = { value, source: 'json-ld', confidence: 'high' };
      break;
    }
  }
  if (address === null && normalizeWhitespace(addressTag) !== '') {
    address = { value: normalizeWhitespace(addressTag), source: 'html', confidence: 'medium' };
  }

  const phones: ValueWithSource<string>[] = [];
  for (const link of options.links) {
    if (link.kind !== 'telephone') {
      continue;
    }
    const payload = link.href.replace(/^tel:/i, '').split(';')[0] ?? '';
    if (usablePhone(payload)) {
      phones.push({ value: payload.trim(), source: 'html', confidence: 'high' });
    }
  }
  for (const node of nodes) {
    for (const phone of readTelephones(node)) {
      if (usablePhone(phone)) {
        phones.push({ value: phone, source: 'html', confidence: 'high' });
      }
    }
  }
  const addressBlock = `${normalizeWhitespace(addressTag)} ${$('footer').first().text()}`;
  for (const match of addressBlock.match(PHONE_PATTERN) ?? []) {
    if (usablePhone(match)) {
      phones.push({ value: normalizeWhitespace(match), source: 'heuristic', confidence: 'medium' });
    }
  }

  const emails: ValueWithSource<string>[] = [];
  for (const link of options.links) {
    if (link.kind !== 'email') {
      continue;
    }
    const payload = link.href.replace(/^mailto:/i, '').split('?')[0] ?? '';
    if (payload.includes('@')) {
      emails.push({ value: payload.trim(), source: 'html', confidence: 'high' });
    }
  }
  for (const match of options.mainText.match(EMAIL_PATTERN) ?? []) {
    emails.push({ value: match.trim().toLowerCase(), source: 'heuristic', confidence: 'medium' });
  }

  const openingHours: OpeningHoursPeriod[] = [];
  const hoursRaw: string[] = [];
  const seenHours = new Set<string>();
  for (const node of nodes) {
    for (const period of readOpeningHours(node)) {
      const key = `${period.day}|${period.opens}|${period.closes}`;
      if (!seenHours.has(key)) {
        seenHours.add(key);
        openingHours.push(period);
      }
    }
    const legacy = node['openingHours'];
    for (const entry of Array.isArray(legacy) ? legacy : [legacy]) {
      if (typeof entry === 'string' && normalizeWhitespace(entry) !== '') {
        hoursRaw.push(normalizeWhitespace(entry));
      }
    }
  }

  const dedupe = (values: readonly ValueWithSource<string>[]): ValueWithSource<string>[] => {
    const seen = new Set<string>();
    const out: ValueWithSource<string>[] = [];
    for (const value of values) {
      const key = value.value.toLowerCase();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      out.push(value);
    }
    return out;
  };

  return {
    name,
    address,
    phones: dedupe(phones),
    emails: dedupe(emails),
    openingHours,
    hoursRaw: uniqueStrings(hoursRaw),
    mapsLinks: options.links
      .filter((link) => isMapsLink({ href: link.href, text: link.text }))
      .map((link) => ({ href: link.href, text: link.text })),
    telLinks: options.links
      .filter((link) => isTelLink(link.href))
      .map((link) => ({ href: link.href, text: link.text })),
    whatsappLinks: options.links
      .filter((link) => parseWhatsappLink(link.href).kind !== 'not-whatsapp')
      .map((link) => ({ href: link.href, text: link.text })),
  };
}
