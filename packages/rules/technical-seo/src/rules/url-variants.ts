import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoPage } from '../types.js';
import { getTechnicalSeoData } from '../input.js';
import { isIndexablePage, parseUrl } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

interface VariantEntry {
  page: TechnicalSeoPage;
  url: string;
}

/** Rule 39: both slash variants of one path serving indexable 200 pages. */
export const inconsistentTrailingSlashRule: AuditRule = {
  id: 'technical-seo.inconsistent-trailing-slash',
  title: 'Inconsistent trailing-slash variants',
  description: 'One path should not be indexable both with and without a trailing slash.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'urls', 'duplicates'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const groups = new Map<string, VariantEntry[]>();
    for (const page of data.pages) {
      const parsed = parseUrl(page.url);
      if (parsed === undefined) {
        continue;
      }
      const path = parsed.pathname;
      if (path === '/') {
        continue;
      }
      const key = `${parsed.protocol}//${parsed.host}${path.replace(/\/+$/, '')}`;
      const bucket = groups.get(key) ?? [];
      bucket.push({ page, url: page.url });
      groups.set(key, bucket);
    }

    const findings: FindingInput[] = [];
    for (const [key, entries] of groups) {
      const variants = new Set(entries.map((entry) => entry.url));
      if (variants.size < 2) {
        continue;
      }
      const indexableVariants = entries.filter((entry) => isIndexablePage(entry.page) === true);
      if (indexableVariants.length < 2) {
        // Redirected or non-indexable variants are valid canonicalisation.
        continue;
      }
      const urls = indexableVariants.map((entry) => entry.url);
      findings.push({
        title: 'Indexable trailing-slash variants of the same path',
        description: `${urls.length} URL variants of the same path are indexable with and without a trailing slash, creating duplicate content.`,
        key: `trailing-slash:${key}`,
        location: urls[0],
        evidence: [
          referenceEvidence('URL variants', urls.join(', ')),
          metricEvidence('Indexable variants', String(urls.length)),
          textEvidence('Resolved path', key),
        ],
        recommendation: `Choose one form (with or without slash) and 301-redirect or canonicalise the other. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
