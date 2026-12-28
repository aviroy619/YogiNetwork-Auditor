import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getSchemaData } from '../input.js';
import { entityTypes, isRatingEntity, numberOf, readProperty } from '../entities.js';
import { pageEntities } from '../validation.js';
import { MANUAL_NOTE, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 19: rating values outside the supported 1-5 scale and invalid counts. */
export const invalidRatingsRule: AuditRule = {
  id: 'schema.invalid-rating',
  title: 'Invalid rating value',
  description: 'Supported rating rich results use a 1-5 scale with non-negative integer review counts.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'ratings', 'rich-results'],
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
        if (!isRatingEntity(entity)) {
          return;
        }
        const problems: string[] = [];
        const ratingValue = readProperty(entity, 'ratingValue');
        if (ratingValue !== undefined && ratingValue !== null) {
          const value = numberOf(ratingValue);
          if (value === undefined) {
            problems.push(`ratingValue "${String(ratingValue)}" is not numeric`);
          } else if (value <= 0 || value > 5) {
            problems.push(`ratingValue ${value} is outside the supported 1-5 scale`);
          }
        }
        const best = numberOf(readProperty(entity, 'bestRating'));
        const worst = numberOf(readProperty(entity, 'worstRating'));
        if (best !== undefined && worst !== undefined && best <= worst) {
          problems.push(`bestRating ${best} must be greater than worstRating ${worst}`);
        }
        for (const property of ['reviewCount', 'ratingCount']) {
          const raw = readProperty(entity, property);
          if (raw === undefined || raw === null) {
            continue;
          }
          const count = numberOf(raw);
          if (count === undefined || count < 0 || !Number.isInteger(count)) {
            problems.push(`${property} "${String(raw)}" is not a non-negative integer`);
          }
        }
        if (problems.length === 0) {
          return;
        }
        findings.push({
          title: 'Rating values are invalid',
          description: `A rating entity on ${page.url} has invalid values: ${problems.join('; ')}.`,
          key: `${page.url}#rating-${entity.blockIndex ?? 0}-${index}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('@type', entityTypes(entity).join(', ')),
            textEvidence('Problems', problems.join('; ')),
          ],
          recommendation: `Use ratingValue between 1 and 5 with non-negative integer review counts. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
