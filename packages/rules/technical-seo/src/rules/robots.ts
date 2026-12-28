import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTechnicalSeoData } from '../input.js';
import { isNoindex } from '../helpers.js';
import { MANUAL_NOTE, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 17: noindex on a page that is not intentionally excluded. */
export const unexpectedNoindexRule: AuditRule = {
  id: 'technical-seo.unexpected-noindex',
  title: 'Unexpected noindex',
  description: 'Pages that should rank must not carry a noindex directive.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  tags: ['technical-seo', 'indexability', 'robots'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (isNoindex(page.robots) !== true) {
        continue;
      }
      if (page.intentionalNoindex === true) {
        continue;
      }
      findings.push({
        title: 'Page is marked noindex',
        description: `${page.url} tells search engines not to index it, but it is not marked as intentionally excluded. If exclusion is intended, confirm it; otherwise the page is missing from search.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Robots directives', (page.robots?.directives ?? []).join(', ') || 'noindex'),
          textEvidence('Marked intentional', page.intentionalNoindex === false ? 'explicitly not intentional' : 'unknown'),
        ],
        recommendation: `Remove the noindex directive from pages that should rank, or mark the page as intentionally excluded. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 18: URLs disallowed by robots.txt. */
export const blockedByRobotsRule: AuditRule = {
  id: 'technical-seo.blocked-by-robots',
  title: 'Blocked by robots.txt',
  description: 'Important URLs must not be disallowed in robots.txt.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  tags: ['technical-seo', 'indexability', 'robots'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.robots?.blockedByRobots !== true) {
        continue;
      }
      findings.push({
        title: 'URL is blocked by robots.txt',
        description: `robots.txt disallows ${page.url}, so crawlers cannot fetch it.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('robots.txt verdict', 'blocked'),
        ],
        recommendation: `Allow the path in robots.txt if the page should be crawled. ${MANUAL_NOTE}`,
      });
    }
    if (findings.length === 0 && data.site?.robotsTxt?.blocksSite === true) {
      findings.push({
        title: 'robots.txt blocks the whole site',
        description: 'The collected robots.txt disallows crawling of the entire site, which hides every page from crawlers.',
        key: context.target.url,
        location: context.target.url,
        evidence: [
          referenceEvidence('Site', context.target.url),
          textEvidence('robots.txt verdict', 'disallow: / (whole site)'),
        ],
        recommendation: `Verify robots.txt is intentional; a site-wide disallow removes the site from search. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 19: contradictory robots directives (meta vs header, index vs noindex). */
export const conflictingRobotsRule: AuditRule = {
  id: 'technical-seo.conflicting-robots-directives',
  title: 'Conflicting robots directives',
  description: 'Robots directives must not contradict each other.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'indexability', 'robots'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const robots = page.robots;
      if (robots === undefined || robots === null) {
        continue;
      }
      const directives = (robots.directives ?? []).map((directive) => directive.trim().toLowerCase());
      const hasIndex = directives.includes('index') || directives.includes('all');
      const hasNoindex = directives.includes('noindex') || directives.includes('none');
      const hasFollow = directives.includes('follow') || directives.includes('all');
      const hasNofollow = directives.includes('nofollow') || directives.includes('none');
      const conflict = robots.conflict === true
        || (hasIndex && hasNoindex)
        || (hasFollow && hasNofollow);
      if (!conflict) {
        continue;
      }
      findings.push({
        title: 'Conflicting robots directives detected',
        description: `${page.url} exposes robots directives that contradict each other, so crawlers may apply an unexpected rule.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Directives', directives.length > 0 ? directives.join(', ') : '(conflict reported by collector)'),
        ],
        recommendation: `Keep a single consistent robots policy per URL (meta robots and X-Robots-Tag must agree). ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
