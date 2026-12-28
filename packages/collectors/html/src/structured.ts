import type { CheerioAPI } from 'cheerio';
import type { SchemaEntity, SchemaFormat, SchemaSyntaxError } from '@yoginetwork/rules-schema';
import { isBlank, normalizeWhitespace, uniqueStrings } from './text.js';

type Scope = ReturnType<CheerioAPI>;

export interface StructuredDataExtraction {
  jsonLdBlocks: unknown[];
  entities: SchemaEntity[];
  syntaxErrors: SchemaSyntaxError[];
  formatsFound: ('json-ld' | 'microdata' | 'rdfa')[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeTypeName(value: string): string {
  const trimmed = value.trim();
  const withoutVocabulary = trimmed
    .replace(/^https?:\/\/schema\.org\//i, '')
    .replace(/^schema:/i, '');
  const segments = withoutVocabulary.split(/[\/#]/).filter((entry) => entry !== '');
  return segments[segments.length - 1] ?? withoutVocabulary;
}

function typesOf(value: unknown): string[] {
  if (typeof value === 'string') {
    const names = value
      .trim()
      .split(/\s+/)
      .map((entry) => normalizeTypeName(entry))
      .filter((entry) => entry !== '');
    return uniqueStrings(names);
  }
  if (Array.isArray(value)) {
    return uniqueStrings(
      value
        .filter((entry): entry is string => typeof entry === 'string')
        .flatMap((entry) => entry.trim().split(/\s+/))
        .map((entry) => normalizeTypeName(entry))
        .filter((entry) => entry !== ''),
    );
  }
  return [];
}

function contextOf(value: unknown): string | null | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (isRecord(value) && typeof value['@vocab'] === 'string') {
    return value['@vocab'];
  }
  return undefined;
}

interface JsonLdWalkState {
  entities: SchemaEntity[];
  blockIndex: number;
}

function jsonLdEntity(
  record: Record<string, unknown>,
  state: JsonLdWalkState,
  inheritedContext: string | null | undefined,
  nested: boolean,
  depth: number,
): SchemaEntity {
  const context = contextOf(record['@context']) ?? inheritedContext;
  const idValue = record['@id'];
  const properties: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (key === '@context' || key === '@type') {
      continue;
    }
    properties[key] = value;
    if (depth >= 5) {
      continue;
    }
    const candidates = Array.isArray(value) ? value : [value];
    for (const candidate of candidates) {
      if (isRecord(candidate) && candidate['@type'] !== undefined) {
        state.entities.push(jsonLdEntity(candidate, state, context, true, depth + 1));
      }
    }
  }
  return {
    id: typeof idValue === 'string' ? idValue : null,
    types: typesOf(record['@type']),
    properties,
    format: 'json-ld',
    context: context ?? (nested ? undefined : null),
    nested,
    blockIndex: state.blockIndex,
  };
}

function extractJsonLd($: CheerioAPI, extraction: StructuredDataExtraction): void {
  $('script[type="application/ld+json"]').each((blockIndex, element) => {
    const raw = $(element).text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      extraction.syntaxErrors.push({
        format: 'json-ld',
        message: error instanceof Error ? error.message : 'Invalid JSON',
        blockIndex,
      });
      return;
    }
    extraction.jsonLdBlocks.push(parsed);
    extraction.formatsFound.push('json-ld');
    const state: JsonLdWalkState = { entities: extraction.entities, blockIndex };
    const roots = Array.isArray(parsed) ? parsed : [parsed];
    for (const root of roots) {
      if (!isRecord(root)) {
        continue;
      }
      const context = contextOf(root['@context']) ?? null;
      const graph = root['@graph'];
      if (graph !== undefined) {
        for (const node of Array.isArray(graph) ? graph : [graph]) {
          if (isRecord(node)) {
            state.entities.push(jsonLdEntity(node, state, context, false, 0));
          }
        }
      }
      // The @graph wrapper itself is not a schema entity.
      if (graph === undefined || root['@type'] !== undefined) {
        state.entities.push(jsonLdEntity(root, state, context, false, 0));
      }
    }
  });
}

function attributeOrText($element: Scope, names: readonly string[]): string {
  for (const name of names) {
    const value = $element.attr(name);
    if (value !== undefined && !isBlank(value)) {
      return normalizeWhitespace(value);
    }
  }
  return normalizeWhitespace($element.text());
}

function scopeProperties($: CheerioAPI, $scope: Scope, format: SchemaFormat): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const attribute = format === 'microdata' ? 'itemprop' : 'property';
  $scope.find('[itemprop], [property]').each((_, propertyElement) => {
    const $property = $(propertyElement);
    const name = $property.attr(attribute);
    if (name === undefined || name.trim() === '') {
      return;
    }
    const closestScope = $property.parents('[itemscope], [typeof]').first();
    if (closestScope.length === 0 || closestScope[0] !== $scope[0]) {
      return;
    }
    const rawValue = attributeOrText($property, ['content', 'datetime', 'resource', 'href', 'src']);
    if (rawValue === '') {
      return;
    }
    const existing = properties[name];
    if (existing === undefined) {
      properties[name] = rawValue;
    } else if (Array.isArray(existing)) {
      existing.push(rawValue);
    } else {
      properties[name] = [existing, rawValue];
    }
  });
  return properties;
}

function scopeEntity(
  $: CheerioAPI,
  $scope: Scope,
  format: SchemaFormat,
  blockIndex: number,
  nested: boolean,
): SchemaEntity {
  const typeAttribute = format === 'microdata' ? 'itemtype' : 'typeof';
  const idAttributes = format === 'microdata' ? ['itemid'] : ['about', 'resource'];
  const id = idAttributes
    .map((name) => $scope.attr(name))
    .find((value) => value !== undefined && value.trim() !== '');
  return {
    id: id === undefined ? null : id.trim(),
    types: typesOf($scope.attr(typeAttribute)),
    properties: scopeProperties($, $scope, format),
    format,
    nested,
    blockIndex,
  };
}

function extractScopes(
  $: CheerioAPI,
  extraction: StructuredDataExtraction,
  format: 'microdata' | 'rdfa',
): void {
  const selector = format === 'microdata' ? '[itemscope]' : '[typeof]';
  $(selector).each((index, element) => {
    const $scope = $(element);
    const parentScope = $scope.parents(selector).first();
    extraction.entities.push(scopeEntity($, $scope, format, index, parentScope.length > 0));
    extraction.formatsFound.push(format);
  });
}

/** Extracts JSON-LD, Microdata and RDFa as format-agnostic schema entities. */
export function extractStructuredData($: CheerioAPI): StructuredDataExtraction {
  const extraction: StructuredDataExtraction = {
    jsonLdBlocks: [],
    entities: [],
    syntaxErrors: [],
    formatsFound: [],
  };
  extractJsonLd($, extraction);
  extractScopes($, extraction, 'microdata');
  extractScopes($, extraction, 'rdfa');
  const formats = uniqueStrings(extraction.formatsFound);
  extraction.formatsFound = formats as ('json-ld' | 'microdata' | 'rdfa')[];
  return extraction;
}

export function findEntityTypes(entities: readonly SchemaEntity[], type: string): SchemaEntity[] {
  const wanted = type.toLowerCase();
  return entities.filter((entity) => (entity.types ?? []).some((entry) => entry.toLowerCase() === wanted));
}

export function nodeProperty(record: Record<string, unknown>, name: string): unknown {
  if (Object.prototype.hasOwnProperty.call(record, name)) {
    return record[name];
  }
  const wanted = name.toLowerCase();
  for (const key of Object.keys(record)) {
    if (key.toLowerCase() === wanted) {
      return record[key];
    }
  }
  return undefined;
}
