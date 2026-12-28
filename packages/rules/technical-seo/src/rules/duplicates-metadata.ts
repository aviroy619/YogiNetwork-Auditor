import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoPage } from '../types.js';
import { getTechnicalSeoData } from '../input.js';
import { groupByValue } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

function duplicateFindings(
  pages: readonly TechnicalSeoPage[],
  read: (page: TechnicalSeoPage) => string | null | undefined,
  kind: 'title' | 'meta description',
): FindingInput[] {
  return groupByValue(pages, read)
    .filter((group) => group.pages.length > 1)
    .map((group) => {
      const pageUrls = group.pages.map((page) => page.url);
      const preview = pageUrls.slice(0, 5).join(', ') + (pageUrls.length > 5 ? ', …' : '');
      return {
        title: `Duplicate ${kind} across ${group.pages.length} pages`,
        description: `${group.pages.length} pages share the same ${kind}, so search engines cannot easily tell them apart.`,
        severity: 'medium',
        confidence: 'high',
        key: `${kind.replace(/\s+/g, '-')}:${group.key}`,
        location: pageUrls[0],
        evidence: [
          referenceEvidence('Pages', preview),
          textEvidence(kind === 'title' ? 'Title' : 'Meta description', group.value),
          metricEvidence('Pages sharing this value', String(group.pages.length)),
        ],
        recommendation: `Give each page a unique ${kind} that matches its content. ${MANUAL_NOTE}`,
      } satisfies FindingInput;
    });
}

/** Rule 5: duplicated titles across the audited pages. */
export const duplicateTitlesRule: AuditRule = {
  id: 'technical-seo.duplicate-titles',
  title: 'Duplicate titles',
  description: 'Each page should have a unique title.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'metadata', 'title', 'duplicates'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    return duplicateFindings(data.pages, (page) => page.title, 'title');
  },
};

/** Rule 9: duplicated meta descriptions across the audited pages. */
export const duplicateMetaDescriptionsRule: AuditRule = {
  id: 'technical-seo.duplicate-meta-descriptions',
  title: 'Duplicate meta descriptions',
  description: 'Each page should have a unique meta description.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'metadata', 'description', 'duplicates'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    return duplicateFindings(data.pages, (page) => page.metaDescription, 'meta description');
  },
};
