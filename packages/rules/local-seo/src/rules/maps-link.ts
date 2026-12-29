import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getLocalSeoData } from '../input.js';
import { isMapsLink } from '../links.js';
import { formatAddressValue, isBlank } from '../normalize.js';
import { selectPrimaryPages } from '../pages.js';
import { metricEvidence, referenceEvidence } from '../evidence.js';

/** Rule 12: businesses with a physical address should link to maps/directions. */
export const missingMapsLinkRule: AuditRule = {
  id: 'local-seo.missing-maps-link',
  title: 'Missing Google Maps or directions link',
  description: 'A physical business should link to directions (Google Maps, Apple Maps or OpenStreetMap).',
  category: 'local-seo',
  defaultSeverity: 'low',
  tags: ['local-seo', 'conversion', 'maps'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const pagesWithLinks = data.pages.filter(
      (page) => page.links !== undefined && page.links !== null,
    );
    if (pagesWithLinks.length === 0 && data.pages.length === 1) {
      return [];
    }

    const businessAddress = data.business?.address;
    const hasAddress = data.pages.some(
      (page) => page.address !== undefined && page.address !== null && !isBlank(formatAddressValue(page.address)),
    ) || (businessAddress !== undefined && businessAddress !== null && !isBlank(formatAddressValue(businessAddress)));
    if (!hasAddress) {
      // Online-only businesses legitimately have no directions link.
      return [];
    }

    const links = pagesWithLinks.flatMap((page) => page.links ?? []);
    if (links.some((link) => isMapsLink(link))) {
      return [];
    }

    const targetUrl = selectPrimaryPages(data.pages)[0]?.url ?? context.target.url;
    const finding: FindingInput = {
      title: 'No maps or directions link found',
      description: data.pages.length > 1
        ? `A physical address is published, but none of the ${data.pages.length} audited business pages link to Google Maps or another directions service.`
        : 'A physical address is published, but none of the audited pages link to Google Maps or another directions service.',
      confidence: 'medium',
      classification: 'heuristic',
      key: targetUrl,
      location: targetUrl,
      evidence: [
        referenceEvidence('Page', targetUrl),
        metricEvidence('Links checked', String(links.length)),
      ],
      recommendation: 'Add a "Get directions" link pointing to the Google Business Profile or a maps URL. Manual fix only: this auditor never modifies the website.',
    };
    return [finding];
  },
};
