import type { AuditRule } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { isContactLink, isSamePage, linksTo } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence } from '../evidence.js';

/** Rule 10: when a contact form exists, visitors must be able to find it. */
export const contactFormNotDiscoverableRule: AuditRule = {
  id: 'conversion.contact-form-not-discoverable',
  title: 'Contact form not discoverable',
  description: 'Visitors should reach the contact form from the navigation or a visible contact link.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['conversion', 'forms', 'navigation'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const formPageUrl = data.contactFormPageUrl;
    if (formPageUrl === undefined || formPageUrl === null || formPageUrl.trim() === '') {
      return [];
    }
    const pagesWithLinks = data.pages.filter(
      (page) => page.links !== undefined && page.links !== null,
    );
    if (pagesWithLinks.length === 0) {
      return [];
    }
    // The form lives on the page visitors already land on.
    if (data.pages.some((page) => page.isPrimary === true && isSamePage(page.url, formPageUrl))) {
      return [];
    }
    const linked = pagesWithLinks.some((page) => (page.links ?? []).some(
      (link) => linksTo(link.href, page.url, formPageUrl) || isContactLink(link),
    ));
    if (linked) {
      return [];
    }
    const linkCount = pagesWithLinks.reduce((total, page) => total + (page.links ?? []).length, 0);
    return [{
      title: 'Contact form cannot be found from the audited pages',
      description: `A contact form exists on ${formPageUrl}, but none of the ${pagesWithLinks.length} audited page(s) link to it or to a contact page.`,
      key: formPageUrl,
      location: formPageUrl,
      evidence: [
        referenceEvidence('Contact form page', formPageUrl),
        metricEvidence('Pages with collected links', String(pagesWithLinks.length)),
        metricEvidence('Links checked', String(linkCount)),
      ],
      recommendation: `Link the contact form from the header/footer navigation or a visible contact button. ${MANUAL_NOTE}`,
    }];
  },
};
