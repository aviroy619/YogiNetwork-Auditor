import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoPage } from '../types.js';
import { getTechnicalSeoData } from '../input.js';
import { isNoindex, urlKey } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

export function indexPages(pages: readonly TechnicalSeoPage[]): Map<string, TechnicalSeoPage> {
  const map = new Map<string, TechnicalSeoPage>();
  for (const page of pages) {
    map.set(urlKey(page.url), page);
    if (page.finalUrl !== undefined && page.finalUrl !== null) {
      map.set(urlKey(page.finalUrl), page);
    }
  }
  return map;
}

/** Rule 42: sitemap entries whose URL failed. */
export const sitemapFailedUrlsRule: AuditRule = {
  id: 'technical-seo.sitemap-failed-urls',
  title: 'Sitemap contains failed URLs',
  description: 'Sitemaps must only list URLs that resolve successfully.',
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
    const findings: FindingInput[] = [];
    for (const entry of sitemap.urls) {
      const status = entry.statusCode;
      if (status === undefined || status === null || status < 400) {
        continue;
      }
      findings.push({
        title: 'Sitemap lists a failing URL',
        description: `The sitemap lists ${entry.url}, which returned HTTP ${status}.`,
        key: `sitemap-failed:${entry.url}`,
        location: entry.url,
        evidence: [
          referenceEvidence('Sitemap URL', entry.url),
          metricEvidence('HTTP status', String(status)),
        ],
        recommendation: `Remove the URL from the sitemap or restore it. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 43: sitemap entries that are noindexed. */
export const sitemapNoindexUrlsRule: AuditRule = {
  id: 'technical-seo.sitemap-noindex-urls',
  title: 'Sitemap contains noindex URLs',
  description: 'A sitemap should not submit URLs that are excluded from indexing.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'sitemaps', 'indexability'],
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
      const noindex = entry.noindex
        ?? (matched === undefined ? undefined : isNoindex(matched.robots));
      if (noindex !== true) {
        continue;
      }
      findings.push({
        title: 'Sitemap lists a noindex URL',
        description: `The sitemap lists ${entry.url}, but that URL is marked noindex.`,
        key: `sitemap-noindex:${entry.url}`,
        location: entry.url,
        evidence: [
          referenceEvidence('Sitemap URL', entry.url),
          textEvidence('Indexing', 'noindex'),
        ],
        recommendation: `Remove the URL from the sitemap or remove the noindex if it should rank. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
