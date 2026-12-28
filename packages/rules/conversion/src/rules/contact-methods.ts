import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import {
  isBlank,
  isContactLink,
  isMailtoHref,
  isTelHref,
} from '../helpers.js';
import type { LinkEvidence } from '../types.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

function resolveLinkSource(
  contactLinks: readonly LinkEvidence[] | null | undefined,
  pageLinks: readonly LinkEvidence[] | null | undefined,
): readonly LinkEvidence[] | undefined {
  if (contactLinks !== undefined && contactLinks !== null) {
    return contactLinks;
  }
  if (pageLinks !== undefined && pageLinks !== null) {
    return pageLinks;
  }
  return undefined;
}

/** Rule 4: commercial pages need at least one accessible (actionable) contact method. */
export const missingAccessibleContactMethodRule: AuditRule = {
  id: 'conversion.missing-accessible-contact-method',
  title: 'Missing accessible contact method',
  description: 'Commercial pages should offer a clickable phone, email or contact link.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['conversion', 'contact', 'accessibility'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.pageType !== 'commercial') {
        continue;
      }
      if (page.contact === undefined && page.links === undefined) {
        continue;
      }
      const links = resolveLinkSource(page.contact?.contactLinks, page.links);
      if (links === undefined) {
        continue;
      }
      const actionable = links.filter(
        (link) => isTelHref(link.href) || isMailtoHref(link.href) || isContactLink(link),
      );
      if (actionable.length > 0) {
        continue;
      }
      const phones = page.contact?.phones ?? [];
      const emails = page.contact?.emails ?? [];
      findings.push({
        title: 'No actionable contact method found',
        description: `${page.url} shows no clickable phone, email or contact link, so visitors cannot reach the business without copying text manually.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          metricEvidence('Links checked', String(links.length)),
          metricEvidence('Phone numbers shown', String(phones.length)),
          metricEvidence('Email addresses shown', String(emails.length)),
        ],
        recommendation: `Link the phone number with tel:, the email with mailto:, and add a visible contact link. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 17: visible business contact information is a basic trust signal. */
export const missingBusinessContactInfoRule: AuditRule = {
  id: 'conversion.missing-business-contact-info',
  title: 'Missing business contact information',
  description: 'Visitors should be able to verify who is behind the website and how to reach them.',
  category: 'conversion',
  defaultSeverity: 'high',
  tags: ['conversion', 'trust', 'contact'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined || data.businessContact === undefined) {
      return [];
    }
    const contact = data.businessContact;
    const phones = (contact?.phones ?? []).filter((phone) => !isBlank(phone));
    const emails = (contact?.emails ?? []).filter((email) => !isBlank(email));
    const hasAddress = !isBlank(contact?.address ?? null);
    if (phones.length > 0 || emails.length > 0 || hasAddress) {
      return [];
    }
    return [{
      title: 'No business contact information found',
      description: 'No phone number, email address or postal address was found anywhere on the audited pages, which weakens trust and makes it hard to verify the business.',
      key: context.target.url,
      location: context.target.url,
      evidence: [
        referenceEvidence('Audited site', context.target.url),
        metricEvidence('Phone numbers', '0'),
        metricEvidence('Email addresses', '0'),
        textEvidence('Postal address', '(none detected)'),
      ],
      recommendation: `Publish at least a business phone number or email and a postal address in the footer or contact page. ${MANUAL_NOTE}`,
    }];
  },
};
