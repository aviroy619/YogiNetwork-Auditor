import type { SchemaEntity } from './types.js';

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

export function parseUrl(value: string): URL | undefined {
  const trimmed = value.trim();
  if (trimmed === '') {
    return undefined;
  }
  try {
    return new URL(trimmed, 'https://relative.invalid');
  } catch {
    return undefined;
  }
}

export function isAbsoluteUrl(value: string): boolean {
  const parsed = parseUrl(value);
  return parsed !== undefined && parsed.host !== 'relative.invalid';
}

export function entityTypes(entity: SchemaEntity): string[] {
  return (entity.types ?? []).filter((type) => typeof type === 'string' && type.trim() !== '');
}

export function hasType(entity: SchemaEntity, types: readonly string[]): boolean {
  const wanted = new Set(types.map((type) => type.toLowerCase()));
  return entityTypes(entity).some((type) => wanted.has(type.toLowerCase()));
}

/** True when the entity is an Organization or LocalBusiness (incl. *Business subtypes). */
export function isOrganizationLike(entity: SchemaEntity): boolean {
  return entityTypes(entity).some((type) => {
    const normalized = type.toLowerCase();
    return normalized === 'organization' || normalized === 'localbusiness' || normalized.endsWith('business');
  });
}

export function isArticleLike(entity: SchemaEntity): boolean {
  return hasType(entity, ['Article', 'NewsArticle', 'BlogPosting']);
}

export function isProduct(entity: SchemaEntity): boolean {
  return hasType(entity, ['Product']);
}

export function isOfferEntity(entity: SchemaEntity): boolean {
  return hasType(entity, ['Offer']);
}

export function isRatingEntity(entity: SchemaEntity): boolean {
  return hasType(entity, ['AggregateRating', 'Rating']);
}

export function readProperty(entity: SchemaEntity, name: string): unknown {
  const properties = entity.properties;
  if (properties === undefined || properties === null) {
    return undefined;
  }
  if (Object.prototype.hasOwnProperty.call(properties, name)) {
    return properties[name];
  }
  const wanted = name.toLowerCase();
  for (const key of Object.keys(properties)) {
    if (key.toLowerCase() === wanted) {
      return properties[key];
    }
  }
  return undefined;
}

export function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

export function isBlankValue(value: unknown): boolean {
  if (value === undefined || value === null) {
    return true;
  }
  if (typeof value === 'string') {
    return value.trim() === '';
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return false;
}

export function scalarString(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') {
    return value.trim();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return undefined;
}

export function numberOf(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

export function isEntityRef(value: unknown): value is Record<string, unknown> & { '@id': string } {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record['@id'] === 'string' && record['@id'].trim() !== '';
}

export function findEntityById(
  entities: readonly SchemaEntity[],
  id: string,
): SchemaEntity | undefined {
  return entities.find((entity) => entity.id === id);
}

/** Resolves an inline entity value or an @id reference inside a page. */
export function resolveEntity(
  value: unknown,
  entities: readonly SchemaEntity[],
): SchemaEntity | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  if (typeof record['@id'] === 'string') {
    const found = findEntityById(entities, record['@id']);
    if (found !== undefined) {
      return found;
    }
  }
  if (record['@type'] !== undefined) {
    return {
      properties: record as Readonly<Record<string, unknown>>,
      types: Array.isArray(record['@type'])
        ? (record['@type'] as unknown[]).map((entry) => String(entry))
        : [String(record['@type'])],
      nested: true,
    };
  }
  return undefined;
}
