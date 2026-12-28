import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTechnicalSeoData } from '../input.js';
import { isBlank, isIndexablePage, isSameUrl, pageUrl, urlKey } from '../helpers.js';
import { indexPages } from './sitemap-basic.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';
/** Rule 44: sitemap entries that canonicalise elsewhere. */
export const sitemapNonCanonicalUrlsRule: AuditRule = {
  id: 'technical-seo.sitemap-non-canonical-urls',
  title: 'Sitemap contains non-canonical URLs',
  description: 'Sitemaps should list canonical URLs only.',
  category: 'technical-seo',
  defaultSeverity: 'low',
  tags: ['technical-seo', 'sitemaps', 'canonical'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const sitemap = data.site?.sitemap;
    if (sitemap === undefined || sitemap === null || sitemap.urls === undefined || sitemap.urls === null) {
      return [];
    }
    const pages = indexPages(data.pages);
    const findings: FindingInput[] = [];
    for (const entry of sitemap.urls) {
      const matched = pages.get(urlKey(entry.url));
      const canonical = entry.canonicalUrl ?? matched?.canonical;
      if (typeof canonical !== 'string' || isBlank(canonical)) {
        continue;
      }
      if (isSameUrl(entry.url, canonical)) {
        continue;
      }
      findings.push({
        title: 'Sitemap lists a non-canonical URL',
        description: `The sitemap lists ${entry.url}, which canonicalises to ${canonical}.`,
        key: `sitemap-canonical:${entry.url}`,
        location: entry.url,
        evidence: [
          referenceEvidence('Sitemap URL', entry.url),
          textEvidence('Canonical', canonical),
        ],
        recommendation: `List the canonical URL in the sitemap instead. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 45: indexable pages that are missing from the sitemap. */
export const sitemapMissingPagesRule: AuditRule = {
  id: 'technical-seo.sitemap-missing-pages',
  title: 'Indexable pages missing from sitemap',
  description: 'Indexable, canonical pages should be listed in the sitemap.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'sitemaps'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const sitemap = data.site?.sitemap;
    if (sitemap === undefined || sitemap === null || sitemap.urls === undefined || sitemap.urls === null) {
      return [];
    }
    const sitemapStatus = sitemap.statusCode;
    if (sitemapStatus !== undefined && sitemapStatus !== null && sitemapStatus >= 400) {
      return [];
    }
    const listed = new Set(sitemap.urls.map((entry) => urlKey(entry.url)));
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (isIndexablePage(page) !== true) {
        continue;
      }
      const url = pageUrl(page);
      if (listed.has(urlKey(url)) || listed.has(urlKey(page.url))) {
        continue;
      }
      findings.push({
        title: 'Indexable page is missing from the sitemap',
        description: `${url} is indexable and canonical but does not appear in the collected sitemap.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          referenceEvidence('Sitemap', sitemap.url ?? '(sitemap)'),
          metricEvidence('Sitemap URLs checked', String(listed.size)),
        ],
        recommendation: `Add the canonical URL to the sitemap. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
