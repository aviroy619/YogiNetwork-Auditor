import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { SchemaValidationProfile } from '../profile.js';
import { isKnownType } from '../profile.js';
import { getSchemaData } from '../input.js';
import { entityTypes } from '../entities.js';
import { pageEntities, topLevelEntities } from '../validation.js';
import { MANUAL_NOTE, attributeEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 2: JSON-LD entities without an effective @context. */
export const missingContextRule: AuditRule = {
  id: 'schema.missing-context',
  title: 'Missing @context',
  description: 'JSON-LD entities need a schema.org @context to be interpreted.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'json-ld'],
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
      topLevelEntities(page).forEach((entity, index) => {
        if (entity.format !== 'json-ld' || entity.context !== null) {
          return;
        }
        findings.push({
          title: 'JSON-LD entity has no @context',
          description: `A JSON-LD entity on ${page.url} does not declare @context, so consumers cannot resolve its vocabulary.`,
          key: `${page.url}#context-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('@type', entityTypes(entity).join(', ') || '(none)'),
            ...(entity.id !== undefined && entity.id !== null ? [attributeEvidence('@id', entity.id)] : []),
            textEvidence('@context', 'missing'),
          ],
          recommendation: `Declare "@context": "https://schema.org" (once per JSON-LD block is enough). ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};

/** Rule 3: entities without any @type. */
export const missingTypeRule: AuditRule = {
  id: 'schema.missing-type',
  title: 'Missing @type',
  description: 'Every structured data entity needs an @type.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema'],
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
      pageEntities(page).forEach((entity, index) => {
        if (entity.types === undefined) {
          return;
        }
        if (entityTypes(entity).length > 0) {
          return;
        }
        findings.push({
          title: 'Structured data entity has no @type',
          description: `An entity on ${page.url} declares no @type, so its properties cannot be validated or understood.`,
          key: `${page.url}#type-${entity.blockIndex ?? 0}-${index}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('@type', '(missing)'),
            ...(entity.id !== undefined && entity.id !== null ? [attributeEvidence('@id', entity.id)] : []),
            textEvidence('Nested', entity.nested === true ? 'yes' : 'no'),
          ],
          recommendation: `Add the schema.org @type (e.g. Organization, Product, Article). ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};

/** Rule 4: types outside the validated profile (heuristic, schema.org-compatible). */
export function createUnrecognizedTypeRule(profile: SchemaValidationProfile): AuditRule {
  return {
    id: 'schema.unrecognized-type',
    title: 'Unrecognized schema type',
    description: 'Types outside the supported validation profile are reported as a heuristic and not validated further.',
    category: 'structured-data',
    defaultSeverity: 'low',
    tags: ['schema'],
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
        topLevelEntities(page).forEach((entity, index) => {
          const types = entityTypes(entity);
          if (types.length === 0) {
            return;
          }
          if (types.some((type) => isKnownType(profile, type))) {
            return;
          }
          findings.push({
            title: 'Schema type is not in the validation profile',
            description: `The type "${types.join(', ')}" on ${page.url} is not covered by profile ${profile.id}@${profile.version}. schema.org may still accept it; it was not validated further.`,
            classification: 'heuristic',
            confidence: 'high',
            key: `${page.url}#unknown-type-${index + 1}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('@type', types.join(', ')),
              textEvidence('Validation profile', `${profile.id}@${profile.version}`),
            ],
            recommendation: `Confirm the type is intentional. Unsupported types are not treated as errors. ${MANUAL_NOTE}`,
          });
        });
      }
      return findings;
    },
  };
}
