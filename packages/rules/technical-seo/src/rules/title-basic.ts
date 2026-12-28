import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTechnicalSeoData } from '../input.js';
import { isBlank } from '../helpers.js';
import { MANUAL_NOTE, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 1: a page without a title element. */
export const missingTitleRule: AuditRule = {
  id: 'technical-seo.missing-title',
  title: 'Missing title',
  description: 'Every page needs a <title> element.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  tags: ['technical-seo', 'metadata', 'title'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.title === undefined || page.title !== null) {
        continue;
      }
      findings.push({
        title: 'Page has no title element',
        description: `${page.url} has no <title> element, so browsers and search engines have no page title to show.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Title', '(no title element)'),
        ],
        recommendation: `Add a unique, descriptive title element inside <head>. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 2: a title element exists but is empty. */
export const emptyTitleRule: AuditRule = {
  id: 'technical-seo.empty-title',
  title: 'Empty title',
  description: 'The title element must contain meaningful text.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  tags: ['technical-seo', 'metadata', 'title'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.title === undefined || page.title === null || !isBlank(page.title)) {
        continue;
      }
      findings.push({
        title: 'Title element is empty',
        description: `The <title> element on ${page.url} contains only whitespace, which leaves the browser tab and search results without a title.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Title', '(empty)'),
        ],
        recommendation: `Fill the title element with a unique, descriptive title. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
