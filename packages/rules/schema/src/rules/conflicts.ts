import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { SchemaEntity } from '../types.js';
import { getSchemaData } from '../input.js';
import { entityTypes, readProperty, scalarString } from '../entities.js';
import { pageEntities, stableStringify } from '../validation.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

const COMPARABLE_PROPERTIES = [
  'name', 'headline', 'telephone', 'email', 'url', 'price', 'priceCurrency', 'ratingValue',
];

/** Rule 9: the same @id declared with conflicting definitions. */
export const conflictingEntityIdsRule: AuditRule = {
  id: 'schema.conflicting-entity-id',
  title: 'Duplicate conflicting entity @id',
  description: 'An @id must describe one entity; conflicting definitions confuse consumers.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'conflicts'],
  evaluate(context) {
    const data = getSchemaData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.entities === undefined || page.entities === null) {
        continue;
      }
      const groups = new Map<string, SchemaEntity[]>();
      for (const entity of pageEntities(page)) {
        if (typeof entity.id !== 'string' || entity.id.trim() === '') {
          continue;
        }
        const bucket = groups.get(entity.id) ?? [];
        bucket.push(entity);
        groups.set(entity.id, bucket);
      }
      for (const [id, entities] of groups) {
        if (entities.length < 2) {
          continue;
        }
        const signatures = new Set(entities.map((entity) => stableStringify({
          types: entityTypes(entity).map((type) => type.toLowerCase()).sort(),
          properties: entity.properties ?? {},
        })));
        if (signatures.size < 2) {
          continue;
        }
        findings.push({
          title: 'Conflicting definitions share one @id',
          description: `The @id "${id}" on ${page.url} is declared ${entities.length} times with different content.`,
          key: `${page.url}#id-conflict-${id}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('@id', id),
            metricEvidence('Declarations', String(entities.length)),
            textEvidence('Types', entities.map((entity) => entityTypes(entity).join('/') || '(none)').join(' | ')),
          ],
          recommendation: `Keep a single definition per @id or use distinct identifiers for distinct entities. ${MANUAL_NOTE}`,
        });
      }
    }
    return findings;
  },
};

/** Rule 10: several entities of the same type disagree on a scalar property. */
export const conflictingEntityPropertiesRule: AuditRule = {
  id: 'schema.conflicting-entity-property',
  title: 'Conflicting entity property values',
  description: 'Entities describing the same thing must not publish contradictory scalar values.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'conflicts'],
  evaluate(context) {
    const data = getSchemaData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.entities === undefined || page.entities === null) {
        continue;
      }
      const groups = new Map<string, { name: string; entities: SchemaEntity[] }>();
      for (const entity of pageEntities(page)) {
        if (entity.nested === true) {
          continue;
        }
        for (const type of entityTypes(entity)) {
          const key = type.toLowerCase();
          const entry = groups.get(key) ?? { name: type, entities: [] };
          entry.entities.push(entity);
          groups.set(key, entry);
        }
      }
      for (const [key, group] of groups) {
        if (group.entities.length < 2) {
          continue;
        }
        for (const property of COMPARABLE_PROPERTIES) {
          const values = new Set<string>();
          for (const entity of group.entities) {
            const value = scalarString(readProperty(entity, property));
            if (value !== undefined) {
              values.add(value);
            }
          }
          if (values.size < 2) {
            continue;
          }
          findings.push({
            title: `Conflicting "${property}" values for ${group.name}`,
            description: `${group.entities.length} ${group.name} entities on ${page.url} publish different values for "${property}".`,
            key: `${page.url}#conflict-${key}-${property}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('@type', group.name),
              textEvidence('Property', property),
              textEvidence('Values', [...values].join(' | ')),
            ],
            recommendation: `Publish one consistent value for "${property}". ${MANUAL_NOTE}`,
          });
        }
      }
    }
    return findings;
  },
};
