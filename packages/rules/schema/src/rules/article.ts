import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getSchemaData } from '../input.js';
import { isArticleLike, isBlankValue, readProperty } from '../entities.js';
import { pageEntities } from '../validation.js';
import { MANUAL_NOTE, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 17: Article rich results need author, image and datePublished. */
export const incompleteArticleRule: AuditRule = {
  id: 'schema.incomplete-article',
  title: 'Incomplete Article structured data',
  description: 'Article rich results require author, image and a published date in addition to the headline.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'article', 'rich-results'],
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
        if (!isArticleLike(entity) || entity.nested === true) {
          return;
        }
        const missing: string[] = [];
        for (const property of ['author', 'image', 'datePublished']) {
          if (isBlankValue(readProperty(entity, property))) {
            missing.push(property);
          }
        }
        if (missing.length === 0) {
          return;
        }
        findings.push({
          title: 'Article structured data is incomplete',
          description: `The article entity on ${page.url} omits ${missing.join(', ')}, which the supported Article rich result expects.`,
          key: `${page.url}#article-${entity.blockIndex ?? 0}-${index}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Missing properties', missing.join(', ')),
            textEvidence('@type', 'Article'),
          ],
          recommendation: `Add author, image and datePublished to the Article markup. This concerns rich-result eligibility, not rankings. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
