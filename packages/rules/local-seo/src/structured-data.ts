import type { BusinessAddress, OpeningHoursPeriod } from './types.js';
import { normalizeDay, normalizeTime } from './hours.js';

export type StructuredDataNode = Record<string, unknown>;

const LOCAL_BUSINESS_TYPES = new Set([
  'LocalBusiness', 'AnimalShelter', 'AutomotiveBusiness', 'ChildCare', 'Dentist',
  'DryCleaningOrLaundry', 'EmergencyService', 'EmploymentAgency', 'EntertainmentBusiness',
  'FinancialService', 'FoodEstablishment', 'GovernmentOffice', 'HealthAndBeautyBusiness',
  'HomeAndConstructionBusiness', 'InternetCafe', 'LegalService', 'LibrarySystem',
  'LodgingBusiness', 'MedicalBusiness', 'ProfessionalService', 'RadioStation',
  'RealEstateAgent', 'RecyclingCenter', 'SelfStorage', 'ShoppingCenter',
  'SportsActivityLocation', 'Store', 'TelevisionStation', 'TouristInformationCenter',
  'TravelAgency',
]);

export function isLocalBusinessType(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some((entry) => isLocalBusinessType(entry));
  }
  if (typeof value !== 'string') {
    return false;
  }
  const type = value.trim();
  return (
    LOCAL_BUSINESS_TYPES.has(type) ||
    /Business$/.test(type) ||
    /(Store|Restaurant)$/.test(type)
  );
}

function collectNodes(value: unknown, out: StructuredDataNode[], depth = 0): void {
  if (value === null || typeof value !== 'object' || depth > 5) {
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectNodes(item, out, depth + 1);
    }
    return;
  }
  const node = value as StructuredDataNode;
  if ('@graph' in node) {
    collectNodes(node['@graph'], out, depth + 1);
  }
  out.push(node);
}

/** Flattens JSON-LD blocks (including @graph) and keeps LocalBusiness nodes only. */
export function extractLocalBusinessNodes(jsonLd: readonly unknown[]): StructuredDataNode[] {
  const candidates: StructuredDataNode[] = [];
  for (const block of jsonLd) {
    collectNodes(block, candidates);
  }
  const seen = new Set<StructuredDataNode>();
  const nodes: StructuredDataNode[] = [];
  for (const node of candidates) {
    if (seen.has(node)) {
      continue;
    }
    seen.add(node);
    if (isLocalBusinessType(node['@type'])) {
      nodes.push(node);
    }
  }
  return nodes;
}

export function readString(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') {
    return value.trim();
  }
  return undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

export function readName(node: StructuredDataNode): string | undefined {
  return readString(node['name']);
}

export function readTelephones(node: StructuredDataNode): string[] {
  const telephone = node['telephone'];
  if (telephone === undefined || telephone === null) {
    return [];
  }
  return asArray(telephone)
    .map((entry) => readString(entry))
    .filter((entry): entry is string => entry !== undefined);
}

export function readAddress(node: StructuredDataNode): BusinessAddress | undefined {
  const address = node['address'];
  if (address === undefined || address === null) {
    return undefined;
  }
  const first = asArray(address)[0];
  if (typeof first === 'string') {
    return { raw: first };
  }
  if (first === null || typeof first !== 'object') {
    return undefined;
  }
  const record = first as Record<string, unknown>;
  const parsed: BusinessAddress = {};
  const streetAddress = readString(record['streetAddress']);
  const addressLocality = readString(record['addressLocality']);
  const addressRegion = readString(record['addressRegion']);
  const postalCode = readString(record['postalCode']);
  const addressCountry = readString(record['addressCountry']);
  if (streetAddress !== undefined) parsed.streetAddress = streetAddress;
  if (addressLocality !== undefined) parsed.addressLocality = addressLocality;
  if (addressRegion !== undefined) parsed.addressRegion = addressRegion;
  if (postalCode !== undefined) parsed.postalCode = postalCode;
  if (addressCountry !== undefined) parsed.addressCountry = addressCountry;
  return Object.keys(parsed).length > 0 ? parsed : undefined;
}

/** Reads opening hours from openingHoursSpecification, used for consistency checks. */
export function readOpeningHours(node: StructuredDataNode): OpeningHoursPeriod[] {
  const specification = node['openingHoursSpecification'];
  if (specification === undefined || specification === null) {
    return [];
  }
  const periods: OpeningHoursPeriod[] = [];
  for (const entry of asArray(specification)) {
    if (entry === null || typeof entry !== 'object') {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const opens = readString(record['opens']);
    const closes = readString(record['closes']);
    const opensTime = opens === undefined ? undefined : normalizeTime(opens);
    const closesTime = closes === undefined ? undefined : normalizeTime(closes);
    if (opensTime === undefined || closesTime === undefined) {
      continue;
    }
    for (const dayValue of asArray(record['dayOfWeek'])) {
      const day = typeof dayValue === 'string' ? normalizeDay(dayValue) : undefined;
      if (day !== undefined) {
        periods.push({ day, opens: opensTime, closes: closesTime });
      }
    }
  }
  return periods;
}

/** True when the node declares opening hours in either supported format. */
export function nodeHasOpeningHours(node: StructuredDataNode): boolean {
  if (readOpeningHours(node).length > 0) {
    return true;
  }
  const legacy = node['openingHours'];
  return asArray(legacy).some((entry) => readString(entry) !== undefined);
}
