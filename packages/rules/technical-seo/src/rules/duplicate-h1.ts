import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoPage } from '../types.js';
import { getTechnicalSeoData } from '../input.js';
import { groupByValue } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

function firstH1(page: TechnicalSeoPage): string | null | undefined {
  if (page.headings === undefined || page.headings === null) {
    return undefined;
  }
  const h1 = page.headings.find((heading) => heading.level === 1);
  if (h1 === undefined) {
    return null;
  }
  return h1.text ?? null;
}

/** Rule 14: the same H1 text across several pages (heuristic). */
export const duplicateH1Rule: AuditRule = {
  id: 'technical-seo.duplicate-h1',
  title: 'Duplicate H1 across pages',
  description: 'Reusing the same H1 on many pages is often a template artefact. This is a heuristic warning.',
  category: 'technical-seo',
  defaultSeverity: 'low',
  tags: ['technical-seo', 'headings', 'duplicates'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const group of groupByValue(data.pages, firstH1)) {
      if (group.pages.length <= 1) {
        continue;
      }
      const pageUrls = group.pages.map((page) => page.url);
      findings.push({
        title: `Same H1 on ${group.pages.length} pages`,
        description: `${group.pages.length} pages use the same H1 heading, which may indicate a templated heading instead of page-specific content.`,
        classification: 'heuristic',
        confidence: 'medium',
        key: `h1:${group.key}`,
        location: pageUrls[0],
        evidence: [
          referenceEvidence('Pages', pageUrls.slice(0, 5).join(', ') + (pageUrls.length > 5 ? ', …' : '')),
          textEvidence('H1 text', group.value),
          metricEvidence('Pages sharing this H1', String(group.pages.length)),
        ],
        recommendation: `Make each page H1 describe that page. This is a heuristic warning, not a ranking rule. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
