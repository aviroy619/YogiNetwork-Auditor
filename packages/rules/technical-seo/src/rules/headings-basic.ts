import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoPage } from '../types.js';
import { getTechnicalSeoData } from '../input.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

function collectedPages(pages: readonly TechnicalSeoPage[]): TechnicalSeoPage[] {
  return pages.filter((page) => page.headings !== undefined && page.headings !== null);
}

/** Rule 10: a page without an H1 heading. */
export const missingH1Rule: AuditRule = {
  id: 'technical-seo.missing-h1',
  title: 'Missing H1 heading',
  description: 'Each page should have one clear H1 heading describing its topic.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'headings'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of collectedPages(data.pages)) {
      const headings = page.headings ?? [];
      if (headings.some((heading) => heading.level === 1)) {
        continue;
      }
      findings.push({
        title: 'Page has no H1 heading',
        description: headings.length === 0
          ? `${page.url} contains no headings at all, so there is no H1 describing the page topic.`
          : `${page.url} contains ${headings.length} heading(s) but none is an H1.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          metricEvidence('Headings detected', String(headings.length)),
          ...(headings.length > 0
            ? [textEvidence('Heading levels', headings.map((heading) => `h${heading.level}`).join(', '))]
            : []),
        ],
        recommendation: `Add one H1 that summarises the page content. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 11: multiple H1 headings (heuristic, not a ranking penalty). */
export const multipleH1Rule: AuditRule = {
  id: 'technical-seo.multiple-h1',
  title: 'Multiple H1 headings',
  description: 'Multiple H1 elements are usually a template artefact. This is a heuristic warning, not a ranking penalty.',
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
      const h1s = (page.headings ?? []).filter((heading) => heading.level === 1);
      if (h1s.length <= 1) {
        continue;
      }
      findings.push({
        title: 'Page has multiple H1 headings',
        description: `${page.url} contains ${h1s.length} H1 headings. One H1 usually gives a clearer document outline.`,
        classification: 'heuristic',
        confidence: 'high',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          metricEvidence('H1 count', String(h1s.length)),
          textEvidence('H1 text', h1s.map((heading, index) => heading.text ?? `#${index + 1}`).join(' | ')),
        ],
        recommendation: `Prefer a single H1 per page. This is a documentation heuristic, not a ranking rule. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
