import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getLocalSeoData } from '../input.js';
import { normalizeText } from '../normalize.js';
import { selectPrimaryPages } from '../pages.js';
import { referenceEvidence, textEvidence } from '../evidence.js';
import type { BusinessAddress } from '../types.js';

const SERVICE_AREA_WORDING = /\b(service area|areas? we (?:\w+ )?serve|we (?:\w+ )?serve|serving|serve (?:the )?(?:area|region|city))\b/i;

/** The locality from a structured address; null when unknown, so the rule makes no claim. */
function localityOf(address: BusinessAddress | string | null | undefined): string | null {
  if (typeof address !== 'object' || address === null) {
    return null;
  }
  const locality = address.addressLocality?.trim();
  return locality === undefined || locality === '' ? null : locality;
}

/**
 * Checks that a business with a known locality names it where search engines and customers look:
 * the page title or main heading, or explicit service-area wording. Heuristic, low confidence.
 */
export const missingLocationTermsRule: AuditRule = {
  id: 'local-seo.missing-location-terms',
  title: 'Business location not named in title or heading',
  description: 'The business locality is not mentioned in the page title or main heading, and no service-area wording was found.',
  category: 'local-seo',
  defaultSeverity: 'low',
  tags: ['local-seo', 'service-area'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const primary = selectPrimaryPages(data.pages)[0];
    if (primary === undefined) {
      return [];
    }
    const locality = localityOf(primary.address) ?? localityOf(data.business?.address);
    if (locality === null) {
      return [];
    }

    const titleAndHeadings = normalizeText([primary.title ?? '', ...(primary.h1s ?? [])].join(' '));
    if (titleAndHeadings.includes(normalizeText(locality))) {
      return [];
    }
    if (SERVICE_AREA_WORDING.test(primary.visibleText ?? '')) {
      return [];
    }

    const targetUrl = primary.url;
    const finding: FindingInput = {
      title: 'Business location not named in title or heading',
      description: `${targetUrl}: the business is located in ${locality}, but that place is not named in the page title or main heading and no service-area wording was found.`,
      confidence: 'low',
      classification: 'heuristic',
      key: targetUrl,
      location: targetUrl,
      evidence: [
        referenceEvidence('Page', targetUrl),
        textEvidence('Locality', locality),
        textEvidence('Title', primary.title ?? 'none'),
      ],
      recommendation: 'Consider naming the town or service area in the page title or main heading where it is accurate. Manual change only: this auditor never modifies the website.',
    };
    return [finding];
  },
};
