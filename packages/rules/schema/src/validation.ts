import type { SchemaEntity, SchemaPage } from './types.js';
import { findTypeProfile, type SchemaValidationProfile, type SchemaValueKind } from './profile.js';
import {
  entityTypes,
  isAbsoluteUrl,
  isEntityRef,
  numberOf,
} from './entities.js';

export function stableStringify(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null';
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entryValue]) => entryValue !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([key, entryValue]) => `${key}:${stableStringify(entryValue)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function describeValue(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return `array(${value.length})`;
  if (typeof value === 'string') return `string("${value.slice(0, 60)}")`;
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record['@id'] === 'string') return `reference(${record['@id']})`;
    if (record['@type'] !== undefined) return 'entity';
    return 'object';
  }
  return typeof value;
}

export function isValidDate(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === '' || !/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return false;
  }
  return !Number.isNaN(Date.parse(trimmed));
}

export function matchesKind(value: unknown, kind: SchemaValueKind): boolean {
  switch (kind) {
    case 'string':
      return typeof value === 'string';
    case 'number':
      return numberOf(value) !== undefined;
    case 'boolean':
      return typeof value === 'boolean';
    case 'url':
      return (typeof value === 'string' && isAbsoluteUrl(value))
        || (isEntityRef(value) && isAbsoluteUrl(value['@id']));
    case 'date':
      return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) && isValidDate(value);
    case 'dateTime':
      return typeof value === 'string' && isValidDate(value);
    case 'entity':
      return value !== null
        && typeof value === 'object'
        && !Array.isArray(value)
        && (isEntityRef(value) || (value as Record<string, unknown>)['@type'] !== undefined);
    case 'array':
      return Array.isArray(value);
    default:
      return true;
  }
}

export interface ResolvedTypeProfile {
  name: string;
  required: readonly string[];
  recommended: readonly string[];
  propertyTypes: Readonly<Record<string, readonly SchemaValueKind[]>>;
}

/** First supported type of the entity, if it is inside the profile. */
export function profileForEntity(
  profile: SchemaValidationProfile,
  entity: SchemaEntity,
): ResolvedTypeProfile | undefined {
  for (const type of entityTypes(entity)) {
    const matched = findTypeProfile(profile, type);
    if (matched !== undefined) {
      return {
        name: matched.name,
        required: matched.profile.required ?? [],
        recommended: matched.profile.recommended ?? [],
        propertyTypes: matched.profile.propertyTypes ?? {},
      };
    }
  }
  return undefined;
}

export function collectIdRefs(value: unknown, refs: string[], depth = 0): void {
  if (depth > 6) {
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      collectIdRefs(entry, refs, depth + 1);
    }
    return;
  }
  if (value === null || typeof value !== 'object') {
    return;
  }
  const record = value as Record<string, unknown>;
  if (isEntityRef(record) && record['@type'] === undefined) {
    refs.push(record['@id']);
    return;
  }
  for (const entry of Object.values(record)) {
    collectIdRefs(entry, refs, depth + 1);
  }
}

export function pageEntities(page: SchemaPage): readonly SchemaEntity[] {
  return page.entities ?? [];
}

export function topLevelEntities(page: SchemaPage): SchemaEntity[] {
  return pageEntities(page).filter((entity) => entity.nested !== true);
}
