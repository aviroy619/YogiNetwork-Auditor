import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTechnicalSeoData } from '../input.js';
import { isBlank, isIndexablePage, isNoindex, isSameUrl, pageUrl, parseUrl } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 20: an indexable URL whose canonical points elsewhere. */
export const indexableNonCanonicalRule: AuditRule = {
  id: 'technical-seo.indexable-non-canonical',
  title: 'Indexable non-canonical URL',
  description: 'A URL that canonicalises elsewhere should not remain indexable.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'indexability', 'canonical'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (typeof page.canonical !== 'string' || isBlank(page.canonical)) {
        continue;
      }
      // Only confirmed when the collector measured that the page is indexable.
      if (isNoindex(page.robots) !== false) {
        continue;
      }
      if (isSameUrl(page.canonical, pageUrl(page))) {
        continue;
      }
      findings.push({
        title: 'Indexable URL canonicalises to another page',
        description: `${page.url} is indexable but declares ${page.canonical} as canonical, so two URLs compete for the same content.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Canonical', page.canonical),
          textEvidence('Indexable', 'yes'),
        ],
        recommendation: `Either let the URL be canonical (self-referencing canonical) or make it non-indexable/redirect it to the canonical URL. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 21: indexable page without a canonical declaration (heuristic). */
export const missingCanonicalRule: AuditRule = {
  id: 'technical-seo.missing-canonical',
  title: 'Missing canonical',
  description: 'A self-referencing canonical is recommended for indexable pages.',
  category: 'technical-seo',
  defaultSeverity: 'low',
  tags: ['technical-seo', 'canonical'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      // canonical === null means collected and confirmed absent; undefined means unknown.
      if (page.canonical !== null) {
        continue;
      }
      if (isIndexablePage(page) !== true) {
        continue;
      }
      findings.push({
        title: 'Indexable page has no canonical URL',
        description: `${page.url} is indexable but declares no canonical URL. A self-referencing canonical helps prevent duplicate-URL variants.`,
        classification: 'heuristic',
        confidence: 'high',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Canonical', '(no canonical tag)'),
        ],
        recommendation: `Add a self-referencing canonical link. This is a recommendation, not an error. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 22: malformed or duplicated canonical tags. */
export const invalidCanonicalRule: AuditRule = {
  id: 'technical-seo.invalid-canonical',
  title: 'Invalid canonical',
  description: 'Canonical URLs must be a single, absolute, valid URL.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'canonical'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.canonical === undefined) {
        continue;
      }
      const count = page.canonicalCount;
      if (count !== undefined && count !== null && count > 1) {
        findings.push({
          title: 'Multiple canonical tags found',
          description: `${page.url} declares ${count} canonical URLs. Crawlers may ignore the canonical when several are present.`,
          key: `${page.url}#canonical-count`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Canonical tags', String(count)),
          ],
          recommendation: `Keep exactly one canonical link per page. ${MANUAL_NOTE}`,
        });
      }
      const canonical = page.canonical;
      if (typeof canonical !== 'string') {
        continue;
      }
      const blank = isBlank(canonical);
      const parsed = blank ? undefined : parseUrl(canonical);
      const relative = parsed !== undefined && parsed.host === 'relative.invalid';
      if (!blank && parsed !== undefined && !relative) {
        continue;
      }
      findings.push({
        title: blank ? 'Canonical URL is empty' : 'Canonical URL is not absolute or valid',
        description: blank
          ? `${page.url} contains an empty canonical href, which crawlers cannot resolve.`
          : `${page.url} declares the canonical "${canonical}" which is not a valid absolute URL.`,
        key: `${page.url}#canonical-invalid`,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Canonical', blank ? '(empty)' : canonical),
        ],
        recommendation: `Use one absolute canonical URL including scheme and host. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
