import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoPage } from '../types.js';
import { getTechnicalSeoData } from '../input.js';
import { isBlank } from '../helpers.js';
import { MANUAL_NOTE, attributeEvidence, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

function isBrokenLink(check: { status?: 'ok' | 'broken' | 'unchecked' | null; statusCode?: number | null }): boolean {
  if (check.status === 'broken') {
    return true;
  }
  return check.statusCode !== undefined && check.statusCode !== null && check.statusCode >= 400;
}

function collectLinks(pages: readonly TechnicalSeoPage[]) {
  return pages.flatMap((page) => (page.links ?? []).map((link, index) => ({ page, link, index })));
}

function brokenLinkFindings(
  pages: readonly TechnicalSeoPage[],
  internal: boolean,
  title: string,
  severity: 'medium' | 'low',
): FindingInput[] {
  const findings: FindingInput[] = [];
  for (const { page, link, index } of collectLinks(pages)) {
    if (link.internal !== internal) {
      continue;
    }
    const check = link.check;
    if (check === undefined || check === null || !isBrokenLink(check)) {
      continue;
    }
    findings.push({
      title,
      description: `The ${internal ? 'internal' : 'external'} link "${link.text ?? link.href}" on ${page.url} points to ${check.url ?? link.href}, which the collector reported as broken.`,
      severity,
      confidence: 'high',
      key: `${page.url}#${internal ? 'internal' : 'external'}-link-${index + 1}`,
      location: page.url,
      evidence: [
        referenceEvidence('Page', page.url),
        attributeEvidence('href', link.href),
        textEvidence('Anchor text', link.text ?? '(empty)'),
        ...(check.statusCode !== undefined && check.statusCode !== null
          ? [metricEvidence('HTTP status', String(check.statusCode))]
          : []),
      ],
      recommendation: `Fix or remove the ${internal ? 'internal' : 'external'} link. Collector checks are advisory; verify manually before editing. ${MANUAL_NOTE}`,
    });
  }
  return findings;
}

/** Rule 26: broken internal links. */
export const brokenInternalLinksRule: AuditRule = {
  id: 'technical-seo.broken-internal-links',
  title: 'Broken internal links',
  description: 'Internal links must resolve successfully.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'links'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    return brokenLinkFindings(data.pages, true, 'Broken internal link', 'medium');
  },
};

/** Rule 27: broken external links. */
export const brokenExternalLinksRule: AuditRule = {
  id: 'technical-seo.broken-external-links',
  title: 'Broken external links',
  description: 'External links should resolve or be removed.',
  category: 'technical-seo',
  defaultSeverity: 'low',
  tags: ['technical-seo', 'links'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    return brokenLinkFindings(data.pages, false, 'Broken external link', 'low');
  },
};

/** Rule 33: links without anchor text or accessible name. */
export const emptyAnchorTextRule: AuditRule = {
  id: 'technical-seo.empty-anchor-text',
  title: 'Empty link anchor text',
  description: 'Links need descriptive text (or an accessible name) so users and crawlers understand them.',
  category: 'technical-seo',
  defaultSeverity: 'low',
  tags: ['technical-seo', 'links', 'accessibility'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const { page, link, index } of collectLinks(data.pages)) {
      if (isBlank(link.text ?? null) && isBlank(link.accessibleName ?? null)) {
        if ((link.href ?? '').trim().toLowerCase().startsWith('javascript:')) {
          continue;
        }
        findings.push({
          title: 'Link has no anchor text',
          description: `A link on ${page.url} pointing to "${link.href}" has no visible text and no accessible name.`,
          key: `${page.url}#anchor-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            attributeEvidence('href', link.href),
            textEvidence('Anchor text', '(empty)'),
            textEvidence('Accessible name', '(none)'),
          ],
          recommendation: `Add descriptive anchor text, or an aria-label for icon links. ${MANUAL_NOTE}`,
        });
      }
    }
    return findings;
  },
};
