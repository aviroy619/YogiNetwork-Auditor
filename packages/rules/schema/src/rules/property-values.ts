import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { SchemaValidationProfile } from '../profile.js';
import { getSchemaData } from '../input.js';
import { entityTypes, readProperty } from '../entities.js';
import { describeValue, matchesKind, pageEntities, profileForEntity } from '../validation.js';
import { MANUAL_NOTE, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 5: property values that do not match the expected kinds. */
export function createInvalidPropertyValueRule(profile: SchemaValidationProfile): AuditRule {
  return {
    id: 'schema.invalid-property-value',
    title: 'Invalid property value type',
    description: 'Property values must match the expected schema.org value kinds.',
    category: 'structured-data',
    defaultSeverity: 'medium',
    tags: ['schema', 'validation'],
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
          for (const [property, kinds] of Object.entries(resolved.propertyTypes)) {
            const value = readProperty(entity, property);
            if (value === undefined || value === null) {
              continue;
            }
            if (kinds.some((kind) => matchesKind(value, kind))) {
              continue;
            }
            findings.push({
              title: `Invalid value type for "${property}"`,
              description: `Property "${property}" of ${resolved.name} on ${page.url} has an unexpected value type.`,
              key: `${page.url}#type-${resolved.name}-${property}-${entity.blockIndex ?? 0}-${index}`,
              location: page.url,
              evidence: [
                referenceEvidence('Page', page.url),
                textEvidence('@type', entityTypes(entity).join(', ')),
                textEvidence('Property', property),
                textEvidence('Expected', kinds.join(' | ')),
                textEvidence('Found', describeValue(value)),
              ],
              recommendation: `Use the expected value kind for "${property}". ${MANUAL_NOTE}`,
            });
          }
        });
      }
      return findings;
    },
  };
}
