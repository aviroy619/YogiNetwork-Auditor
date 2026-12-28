import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getSchemaData } from '../input.js';
import { asArray, hasType, numberOf, readProperty, resolveEntity } from '../entities.js';
import { pageEntities } from '../validation.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 14: breadcrumb item positions must be sequential starting at 1. */
export const invalidBreadcrumbPositionsRule: AuditRule = {
  id: 'schema.invalid-breadcrumb-positions',
  title: 'Invalid breadcrumb positions',
  description: 'Breadcrumb ListItem positions must be sequential integers starting at 1.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'breadcrumbs'],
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
      const entities = pageEntities(page);
      entities.forEach((entity, index) => {
        if (!hasType(entity, ['BreadcrumbList'])) {
          return;
        }
        const items = asArray(readProperty(entity, 'itemListElement'));
        if (items.length === 0) {
          return;
        }
        const problems: string[] = [];
        items.forEach((raw, itemIndex) => {
          const item = resolveEntity(raw, entities);
          if (item === undefined) {
            problems.push(`item ${itemIndex + 1}: unresolved item`);
            return;
          }
          const position = numberOf(readProperty(item, 'position'));
          if (position === undefined) {
            problems.push(`item ${itemIndex + 1}: missing position`);
            return;
          }
          if (!Number.isInteger(position) || position !== itemIndex + 1) {
            problems.push(`item ${itemIndex + 1}: position ${position}`);
          }
        });
        if (problems.length === 0) {
          return;
        }
        findings.push({
          title: 'Breadcrumb positions are not sequential',
          description: `The BreadcrumbList on ${page.url} has ${problems.length} item position problem(s); positions should be 1..${items.length} in order.`,
          key: `${page.url}#breadcrumb-${entity.blockIndex ?? 0}-${index}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Problems', problems.join(', ')),
            metricEvidence('Items', String(items.length)),
          ],
          recommendation: `Number breadcrumb items 1, 2, 3… in display order. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
