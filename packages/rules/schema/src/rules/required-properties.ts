import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { SchemaValidationProfile } from '../profile.js';
import { getSchemaData } from '../input.js';
import { asArray, entityTypes, isBlankValue, readProperty } from '../entities.js';
import { pageEntities, profileForEntity } from '../validation.js';
import { MANUAL_NOTE, NO_RANKING_CLAIM, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 6: required properties for supported rich-result types. */
export function createMissingRequiredPropertiesRule(profile: SchemaValidationProfile): AuditRule {
  return {
    id: 'schema.missing-required-property',
    title: 'Missing required property',
    description: 'Supported rich-result types must include their required properties.',
    category: 'structured-data',
    defaultSeverity: 'medium',
    tags: ['schema', 'rich-results'],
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
          const resolved = profileForEntity(profile, entity);
          if (resolved === undefined) {
            return;
          }
          for (const property of resolved.required) {
            const value = readProperty(entity, property);
            const present = !isBlankValue(value)
              && asArray(value).some((entry) => !isBlankValue(entry));
            if (present) {
              continue;
            }
            findings.push({
              title: `Missing required property "${property}"`,
              description: `${resolved.name} on ${page.url} does not provide the required property "${property}", so it is not eligible for the supported rich result.`,
              key: `${page.url}#required-${resolved.name}-${property}-${entity.blockIndex ?? 0}-${index}`,
              location: page.url,
              evidence: [
                referenceEvidence('Page', page.url),
                textEvidence('@type', entityTypes(entity).join(', ')),
                textEvidence('Required property', property),
                textEvidence('Validation profile', `${profile.id}@${profile.version}`),
              ],
              recommendation: `Add the required "${property}" property. This is about rich-result eligibility, not a ranking penalty. ${MANUAL_NOTE}`,
            });
          }
        });
      }
      return findings;
    },
  };
}

/** Rule 7: recommended (optional) properties — always heuristic, never ranking claims. */
export function createMissingRecommendedPropertiesRule(profile: SchemaValidationProfile): AuditRule {
  return {
    id: 'schema.missing-recommended-property',
    title: 'Missing recommended property',
    description: 'Optional properties improve rich results but are not required and do not affect rankings.',
    category: 'structured-data',
    defaultSeverity: 'low',
    tags: ['schema', 'rich-results'],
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
          const resolved = profileForEntity(profile, entity);
          if (resolved === undefined) {
            return;
          }
          const missing: string[] = [];
          for (const property of resolved.recommended) {
            const value = readProperty(entity, property);
            const present = !isBlankValue(value)
              && asArray(value).some((entry) => !isBlankValue(entry));
            if (!present) {
              missing.push(property);
            }
          }
          if (missing.length === 0) {
            return;
          }
          findings.push({
            title: `Recommended ${resolved.name} properties are missing`,
            description: `${resolved.name} on ${page.url} omits optional properties that would enrich the rich result: ${missing.join(', ')}.`,
            classification: 'heuristic',
            confidence: 'high',
            key: `${page.url}#recommended-${resolved.name}-${entity.blockIndex ?? 0}-${index}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('@type', entityTypes(entity).join(', ')),
              textEvidence('Missing optional properties', missing.join(', ')),
              metricEvidence('Property count', String(resolved.recommended.length)),
            ],
            recommendation: `Add the optional properties where accurate. ${NO_RANKING_CLAIM} ${MANUAL_NOTE}`,
          });
        });
      }
      return findings;
    },
  };
}
