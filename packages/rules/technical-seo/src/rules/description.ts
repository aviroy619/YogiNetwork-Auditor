import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoConfig } from '../config.js';
import { getTechnicalSeoData } from '../input.js';
import { isBlank } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 6: missing (or empty) meta description. */
export const missingMetaDescriptionRule: AuditRule = {
  id: 'technical-seo.missing-meta-description',
  title: 'Missing meta description',
  description: 'Pages should provide a meta description that search engines can show in results.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'metadata', 'description'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const description = page.metaDescription;
      if (description === undefined) {
        continue;
      }
      if (description !== null && !isBlank(description)) {
        continue;
      }
      findings.push({
        title: description === null ? 'Meta description is missing' : 'Meta description is empty',
        description: description === null
          ? `${page.url} has no meta description, so search engines must generate a snippet from page content.`
          : `The meta description on ${page.url} is empty.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Meta description', description === null ? '(no meta tag)' : '(empty)'),
        ],
        recommendation: `Write a unique meta description summarising the page. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 7: short meta description (guideline warning). */
export function createShortMetaDescriptionRule(config: TechnicalSeoConfig): AuditRule {
  return {
    id: 'technical-seo.short-meta-description',
    title: 'Short meta description',
    description: 'Short meta descriptions may leave too little information for users in search results.',
    category: 'technical-seo',
    defaultSeverity: 'low',
    tags: ['technical-seo', 'metadata', 'description'],
    evaluate(context) {
      const data = getTechnicalSeoData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const description = page.metaDescription;
        if (typeof description !== 'string' || isBlank(description)) {
          continue;
        }
        const length = description.trim().length;
        if (length >= config.metaDescriptionMinLength) {
          continue;
        }
        findings.push({
          title: 'Meta description is shorter than the configured guideline',
          description: `The meta description on ${page.url} is ${length} characters, below the configured minimum of ${config.metaDescriptionMinLength}.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Meta description', description),
            metricEvidence('Length (characters)', String(length)),
            metricEvidence('Configured minimum', String(config.metaDescriptionMinLength)),
          ],
          recommendation: `Describe the page value in one or two sentences. This length guideline is a heuristic. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 8: long meta description (guideline warning). */
export function createLongMetaDescriptionRule(config: TechnicalSeoConfig): AuditRule {
  return {
    id: 'technical-seo.long-meta-description',
    title: 'Long meta description',
    description: 'Long meta descriptions are usually truncated in search results.',
    category: 'technical-seo',
    defaultSeverity: 'low',
    tags: ['technical-seo', 'metadata', 'description'],
    evaluate(context) {
      const data = getTechnicalSeoData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const description = page.metaDescription;
        if (typeof description !== 'string' || isBlank(description)) {
          continue;
        }
        const length = description.trim().length;
        if (length <= config.metaDescriptionMaxLength) {
          continue;
        }
        findings.push({
          title: 'Meta description is longer than the configured guideline',
          description: `The meta description on ${page.url} is ${length} characters, above the configured maximum of ${config.metaDescriptionMaxLength}, so it may be truncated.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Meta description', description),
            metricEvidence('Length (characters)', String(length)),
            metricEvidence('Configured maximum', String(config.metaDescriptionMaxLength)),
          ],
          recommendation: `Move the key message to the start and trim the description. This length guideline is a heuristic. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}
