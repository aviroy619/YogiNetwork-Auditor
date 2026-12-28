import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoConfig } from '../config.js';
import { getTechnicalSeoData } from '../input.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence } from '../evidence.js';

/** Rule 31: orphan pages, only when crawl coverage is sufficient. */
export function createOrphanPagesRule(config: TechnicalSeoConfig): AuditRule {
  return {
    id: 'technical-seo.orphan-pages',
    title: 'Orphan pages',
    description: 'Pages with no internal links cannot be discovered by visitors or crawlers.',
    category: 'technical-seo',
    defaultSeverity: 'medium',
    tags: ['technical-seo', 'crawl', 'links'],
    evaluate(context) {
      const data = getTechnicalSeoData(context);
      if (data === undefined) {
        return [];
      }
      const coverage = data.site?.crawlCoverage;
      if (coverage === undefined || coverage === null) {
        return [];
      }
      if (coverage.sufficient === false) {
        return [];
      }
      if (coverage.sufficient !== true) {
        const ratio = coverage.coverageRatio;
        if (ratio === undefined || ratio === null || ratio < config.minCrawlCoverageRatio) {
          return [];
        }
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        if (page.isOrphan !== true) {
          continue;
        }
        findings.push({
          title: 'Page has no internal links pointing to it',
          description: `${page.url} was discovered but no internal link references it, so it is reachable only by direct URL.`,
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Crawl coverage', coverage.coverageRatio !== undefined && coverage.coverageRatio !== null
              ? `${Math.round(coverage.coverageRatio * 100)}%`
              : 'sufficient'),
            ...(coverage.pagesDiscovered !== undefined && coverage.pagesDiscovered !== null
              ? [metricEvidence('Pages discovered', String(coverage.pagesDiscovered))]
              : []),
          ],
          recommendation: `Link the orphan page from a relevant hub, navigation or sitemap. This is only reported when crawl coverage is sufficient. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 32: pages deeper than the configured crawl depth (heuristic). */
export function createExcessiveCrawlDepthRule(config: TechnicalSeoConfig): AuditRule {
  return {
    id: 'technical-seo.excessive-crawl-depth',
    title: 'Excessive crawl depth',
    description: 'Pages clicked many times from the homepage are crawled and visited less often. This is a heuristic warning.',
    category: 'technical-seo',
    defaultSeverity: 'low',
    tags: ['technical-seo', 'crawl'],
    evaluate(context) {
      const data = getTechnicalSeoData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const depth = page.crawlDepth;
        if (depth === undefined || depth === null || depth <= config.maxCrawlDepth) {
          continue;
        }
        findings.push({
          title: 'Page is buried deep in the crawl graph',
          description: `${page.url} sits ${depth} clicks from the start URL, above the configured maximum of ${config.maxCrawlDepth}.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Crawl depth', String(depth)),
            metricEvidence('Configured maximum', String(config.maxCrawlDepth)),
          ],
          recommendation: `Add a shorter internal path (navigation or hub links). Depth is a heuristic, not a ranking rule. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}
