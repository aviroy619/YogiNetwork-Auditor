import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoPage } from '../types.js';
import { getTechnicalSeoData } from '../input.js';
import { isBlank } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

function collectedPages(pages: readonly TechnicalSeoPage[]): TechnicalSeoPage[] {
  return pages.filter((page) => page.headings !== undefined && page.headings !== null);
}

/** Rule 12: headings with empty text. */
export const emptyHeadingsRule: AuditRule = {
  id: 'technical-seo.empty-headings',
  title: 'Empty headings',
  description: 'Headings must contain text to give the document structure.',
  category: 'technical-seo',
  defaultSeverity: 'low',
  tags: ['technical-seo', 'headings'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of collectedPages(data.pages)) {
      (page.headings ?? []).forEach((heading, index) => {
        if (!isBlank(heading.text ?? null)) {
          return;
        }
        findings.push({
          title: 'Heading has no text',
          description: `An h${heading.level} heading on ${page.url} is empty, so it adds no information for users or assistive technology.`,
          key: `${page.url}#heading-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Heading level', `h${heading.level}`),
            textEvidence('Text', '(empty)'),
          ],
          recommendation: `Add text or remove the empty heading element. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};

/** Rule 13: heading levels that skip (heuristic). */
export const brokenHeadingHierarchyRule: AuditRule = {
  id: 'technical-seo.broken-heading-hierarchy',
  title: 'Broken heading hierarchy',
  description: 'Heading levels should not skip levels. This is a heuristic structural warning.',
  category: 'technical-seo',
  defaultSeverity: 'low',
  tags: ['technical-seo', 'headings'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of collectedPages(data.pages)) {
      const headings = page.headings ?? [];
      const jumps: string[] = [];
      for (let index = 1; index < headings.length; index += 1) {
        const previous = headings[index - 1]!;
        const current = headings[index]!;
        if (current.level - previous.level > 1) {
          jumps.push(`h${previous.level} → h${current.level}`);
        }
      }
      if (jumps.length === 0) {
        continue;
      }
      findings.push({
        title: 'Heading hierarchy skips levels',
        description: `${page.url} jumps heading levels ${jumps.length} time(s), which makes the document outline harder to follow.`,
        classification: 'heuristic',
        confidence: 'high',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Level jumps', jumps.slice(0, 5).join(', ')),
          metricEvidence('Jumps detected', String(jumps.length)),
        ],
        recommendation: `Keep heading levels sequential (h2 after h1, h3 after h2) or use CSS for visual sizing. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
