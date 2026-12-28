import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { SchemaValidationProfile } from '../profile.js';
import { getSchemaData } from '../input.js';
import { asArray, entityTypes, isEntityRef, isAbsoluteUrl, readProperty } from '../entities.js';
import { pageEntities, profileForEntity } from '../validation.js';
import { MANUAL_NOTE, attributeEvidence, referenceEvidence, textEvidence } from '../evidence.js';

function urlProblems(value: unknown): string[] {
  const problems: string[] = [];
  for (const entry of asArray(value)) {
    if (typeof entry === 'string') {
      if (!isAbsoluteUrl(entry)) {
        problems.push(entry);
      }
    } else if (isEntityRef(entry)) {
      if (!isAbsoluteUrl(entry['@id'])) {
        problems.push(entry['@id']);
      }
    }
  }
  return problems;
}

/** Rule 8: URL-typed properties and @id values must be valid absolute URLs. */
export function createInvalidUrlRule(profile: SchemaValidationProfile): AuditRule {
  return {
    id: 'schema.invalid-url',
    title: 'Invalid structured data URL',
    description: 'URL properties and entity identifiers must be valid absolute URLs.',
    category: 'structured-data',
    defaultSeverity: 'medium',
    tags: ['schema', 'urls'],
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
          if (typeof entity.id === 'string' && entity.id.trim() !== '') {
            const isFragment = entity.id.trim().startsWith('#');
            if (!isFragment && !isAbsoluteUrl(entity.id)) {
              findings.push({
                title: 'Entity @id is not a valid URL',
                description: `An entity on ${page.url} uses the @id "${entity.id}", which is neither an absolute URL nor a local fragment.`,
                key: `${page.url}#id-url-${entity.blockIndex ?? 0}-${index}`,
                location: page.url,
                evidence: [
                  referenceEvidence('Page', page.url),
                  attributeEvidence('@id', entity.id),
                ],
                recommendation: `Use an absolute URL or a "#fragment" identifier. ${MANUAL_NOTE}`,
              });
            }
          }
          const resolved = profileForEntity(profile, entity);
          if (resolved === undefined) {
            return;
          }
          for (const [property, kinds] of Object.entries(resolved.propertyTypes)) {
            if (!kinds.includes('url')) {
              continue;
            }
            const value = readProperty(entity, property);
            if (value === undefined || value === null) {
              continue;
            }
            const problems = urlProblems(value);
            if (problems.length === 0) {
              continue;
            }
            findings.push({
              title: `Invalid URL in "${property}"`,
              description: `Property "${property}" of ${resolved.name} on ${page.url} contains URLs that are not absolute/valid.`,
              key: `${page.url}#url-${resolved.name}-${property}-${entity.blockIndex ?? 0}-${index}`,
              location: page.url,
              evidence: [
                referenceEvidence('Page', page.url),
                textEvidence('@type', entityTypes(entity).join(', ')),
                textEvidence('Property', property),
                textEvidence('Invalid values', problems.join(', ')),
              ],
              recommendation: `Use absolute https URLs for "${property}". ${MANUAL_NOTE}`,
            });
          }
        });
      }
      return findings;
    },
  };
}
