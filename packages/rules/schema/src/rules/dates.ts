import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getSchemaData } from '../input.js';
import { entityTypes, readProperty } from '../entities.js';
import { isValidDate, pageEntities } from '../validation.js';
import { MANUAL_NOTE, referenceEvidence, textEvidence } from '../evidence.js';

const DATE_PROPERTIES = [
  'datePublished', 'dateModified', 'dateCreated', 'uploadDate', 'startDate', 'endDate',
];

/** Rule 18: invalid date values and impossible date ordering. */
export const invalidDatesRule: AuditRule = {
  id: 'schema.invalid-date',
  title: 'Invalid date value',
  description: 'Date properties must be valid ISO 8601 dates and dateModified cannot precede datePublished.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'dates'],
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
        for (const property of DATE_PROPERTIES) {
          const value = readProperty(entity, property);
          if (typeof value !== 'string' || value.trim() === '') {
            continue;
          }
          if (isValidDate(value)) {
            continue;
          }
          findings.push({
            title: `Invalid date in "${property}"`,
            description: `Property "${property}" on ${page.url} contains "${value}", which is not a valid ISO 8601 date.`,
            key: `${page.url}#date-${property}-${entity.blockIndex ?? 0}-${index}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('@type', entityTypes(entity).join(', ')),
              textEvidence('Property', property),
              textEvidence('Value', value),
            ],
            recommendation: `Use ISO 8601 (YYYY-MM-DD or full dateTime) for "${property}". ${MANUAL_NOTE}`,
          });
        }
        const published = readProperty(entity, 'datePublished');
        const modified = readProperty(entity, 'dateModified');
        if (typeof published === 'string' && typeof modified === 'string'
          && isValidDate(published) && isValidDate(modified)
          && Date.parse(modified) < Date.parse(published)) {
          findings.push({
            title: 'dateModified is earlier than datePublished',
            description: `On ${page.url} the modified date (${modified}) precedes the published date (${published}).`,
            key: `${page.url}#date-order-${entity.blockIndex ?? 0}-${index}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('datePublished', published),
              textEvidence('dateModified', modified),
            ],
            recommendation: `Correct the dates so dateModified is on or after datePublished. ${MANUAL_NOTE}`,
          });
        }
      });
    }
    return findings;
  },
};
