import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoConfig } from '../config.js';
import { getTechnicalSeoData } from '../input.js';
import { isBlank } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 3: short title (guideline warning, not a ranking penalty). */
export function createShortTitleRule(config: TechnicalSeoConfig): AuditRule {
  return {
    id: 'technical-seo.short-title',
    title: 'Short title',
    description: 'Short titles may not describe the page fully. This is a guideline warning, not a ranking penalty.',
    category: 'technical-seo',
    defaultSeverity: 'low',
    tags: ['technical-seo', 'metadata', 'title'],
    evaluate(context) {
      const data = getTechnicalSeoData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        if (typeof page.title !== 'string' || isBlank(page.title)) {
          continue;
        }
        const length = page.title.trim().length;
        if (length >= config.titleMinLength) {
          continue;
        }
        findings.push({
          title: 'Title is shorter than the configured guideline',
          description: `The title on ${page.url} is ${length} characters, below the configured minimum of ${config.titleMinLength}. Make sure it still describes the page clearly for users.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Title', page.title),
            metricEvidence('Length (characters)', String(length)),
            metricEvidence('Configured minimum', String(config.titleMinLength)),
          ],
          recommendation: `Consider a more descriptive title. This length guideline is a heuristic, not a ranking rule. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 4: long title (guideline warning, not a ranking penalty). */
export function createLongTitleRule(config: TechnicalSeoConfig): AuditRule {
  return {
    id: 'technical-seo.long-title',
    title: 'Long title',
    description: 'Long titles are often truncated in search results. This is a guideline warning, not a ranking penalty.',
    category: 'technical-seo',
    defaultSeverity: 'low',
    tags: ['technical-seo', 'metadata', 'title'],
    evaluate(context) {
      const data = getTechnicalSeoData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        if (typeof page.title !== 'string' || isBlank(page.title)) {
          continue;
        }
        const length = page.title.trim().length;
        if (length <= config.titleMaxLength) {
          continue;
        }
        findings.push({
          title: 'Title is longer than the configured guideline',
          description: `The title on ${page.url} is ${length} characters, above the configured maximum of ${config.titleMaxLength}. It may be truncated in search results.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Title', page.title),
            metricEvidence('Length (characters)', String(length)),
            metricEvidence('Configured maximum', String(config.titleMaxLength)),
          ],
          recommendation: `Shorten the title so the important part appears first in search results. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}
