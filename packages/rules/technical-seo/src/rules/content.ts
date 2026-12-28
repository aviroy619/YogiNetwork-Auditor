import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoConfig } from '../config.js';
import { getTechnicalSeoData } from '../input.js';
import { groupByValue } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 15: potentially thin content (heuristic, not a ranking penalty). */
export function createThinContentRule(config: TechnicalSeoConfig): AuditRule {
  return {
    id: 'technical-seo.thin-content',
    title: 'Potentially thin content',
    description: 'Pages with very little text may not satisfy visitors. This is a heuristic warning, not a ranking penalty.',
    category: 'technical-seo',
    defaultSeverity: 'low',
    tags: ['technical-seo', 'content'],
    evaluate(context) {
      const data = getTechnicalSeoData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const wordCount = page.wordCount;
        if (wordCount === undefined || wordCount === null) {
          continue;
        }
        if (wordCount >= config.thinContentWordCount) {
          continue;
        }
        findings.push({
          title: 'Page content may be too thin',
          description: `${page.url} has roughly ${wordCount} words, below the configured guideline of ${config.thinContentWordCount}. Confirm the page answers the visitor question.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Word count', String(wordCount)),
            metricEvidence('Configured minimum', String(config.thinContentWordCount)),
          ],
          recommendation: `Add genuinely useful content where the page is meant to inform or convert. Content length is a heuristic, not a direct ranking factor. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 16: exact duplicate main content across pages. */
export const duplicateMainContentRule: AuditRule = {
  id: 'technical-seo.duplicate-main-content',
  title: 'Duplicate main content',
  description: 'Pages with identical main content compete with each other for the same queries.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'content', 'duplicates'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const group of groupByValue(data.pages, (page) => page.mainContentHash)) {
      if (group.pages.length <= 1) {
        continue;
      }
      const pageUrls = group.pages.map((page) => page.url);
      const preview = pageUrls.slice(0, 5).join(', ') + (pageUrls.length > 5 ? ', …' : '');
      findings.push({
        title: `Identical main content on ${group.pages.length} pages`,
        description: `${group.pages.length} pages share the same main content hash, so they are exact duplicates.`,
        key: `content:${group.key}`,
        location: pageUrls[0],
        evidence: [
          referenceEvidence('Pages', preview),
          textEvidence('Content signature', group.value),
          metricEvidence('Pages sharing this content', String(group.pages.length)),
        ],
        recommendation: `Make one page the canonical destination (canonical tag or redirect) or write unique content for each URL. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
