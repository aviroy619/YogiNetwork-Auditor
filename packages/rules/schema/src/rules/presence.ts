import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { SchemaData } from '../types.js';
import { getSchemaData } from '../input.js';
import { hasType, isOrganizationLike } from '../entities.js';
import { pageEntities } from '../validation.js';
import { MANUAL_NOTE, referenceEvidence, textEvidence } from '../evidence.js';

function hasCollectedEntities(page: SchemaData['pages'][number]): boolean {
  return page.entities !== undefined && page.entities !== null;
}

/** Rule 12: Organization/LocalBusiness markup that the site explicitly expects. */
export const missingOrganizationSchemaRule: AuditRule = {
  id: 'schema.missing-organization',
  title: 'Missing Organization or LocalBusiness schema',
  description: 'Sites that declare organization markup as expected should include it on the home page.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'organization'],
  evaluate(context) {
    const data = getSchemaData(context);
    if (data === undefined || data.site?.organizationExpected !== true) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.pageType !== 'home' || !hasCollectedEntities(page)) {
        continue;
      }
      if (pageEntities(page).some((entity) => isOrganizationLike(entity))) {
        continue;
      }
      findings.push({
        title: 'Home page has no Organization or LocalBusiness entity',
        description: `${page.url} is the home page of a site expected to describe its organization, but no Organization/LocalBusiness entity was found.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Expected', 'Organization or LocalBusiness'),
          textEvidence('Entities found', String(pageEntities(page).length)),
        ],
        recommendation: `Add Organization or LocalBusiness markup to the home page. This rule only runs when the site declares organization markup as expected. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 13: BreadcrumbList where breadcrumb navigation is present/expected. */
export const missingBreadcrumbSchemaRule: AuditRule = {
  id: 'schema.missing-breadcrumb',
  title: 'Missing BreadcrumbList schema',
  description: 'Pages with visible breadcrumb navigation should describe it with BreadcrumbList markup.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'breadcrumbs'],
  evaluate(context) {
    const data = getSchemaData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const applicable = page.hasBreadcrumbNavigation === true
        || (data.site?.breadcrumbsExpected === true
          && page.pageType !== undefined
          && page.pageType !== null
          && page.pageType !== 'home');
      if (!applicable || !hasCollectedEntities(page)) {
        continue;
      }
      if (pageEntities(page).some((entity) => hasType(entity, ['BreadcrumbList']))) {
        continue;
      }
      findings.push({
        title: 'Page has no BreadcrumbList schema',
        description: `${page.url} shows breadcrumb navigation, but no BreadcrumbList entity was found.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Visible breadcrumbs', page.hasBreadcrumbNavigation === true ? 'yes' : 'expected by site settings'),
        ],
        recommendation: `Add BreadcrumbList markup that mirrors the visible breadcrumb trail. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
