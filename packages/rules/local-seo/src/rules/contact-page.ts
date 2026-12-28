import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getLocalSeoData } from '../input.js';
import { isContactLink, isContactUrl } from '../links.js';
import { metricEvidence, referenceEvidence } from '../evidence.js';

/** Rule 4: the site must expose a contact page, contact link or contact form. */
export const missingContactPageRule: AuditRule = {
  id: 'local-seo.missing-contact-page',
  title: 'Missing contact page',
  description: 'Visitors and search engines need an obvious way to contact the business.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['local-seo', 'conversion', 'contact'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const pages = data.pages;
    const pagesWithLinks = pages.filter((page) => page.links !== undefined && page.links !== null);
    const pagesWithFormFlag = pages.filter(
      (page) => page.hasContactForm !== undefined && page.hasContactForm !== null,
    );

    const hasContactPage = pages.some((page) => isContactUrl(page.url));
    const hasContactForm = pagesWithFormFlag.some((page) => page.hasContactForm === true);
    const contactLinks = pagesWithLinks.flatMap((page) => page.links ?? []).filter(isContactLink);

    if (hasContactPage || hasContactForm || contactLinks.length > 0) {
      return [];
    }

    // Nothing was collected: this is missing evidence, not a confirmed issue.
    if (pagesWithLinks.length === 0 && pagesWithFormFlag.length === 0) {
      return [];
    }

    const targetUrl = pages[0]?.url ?? context.target.url;
    const finding: FindingInput = {
      title: 'No contact page or contact link found',
      description: `No contact page, contact link or contact form was detected across ${pages.length} audited page(s). Visitors have no clear way to reach the business.`,
      confidence: 'high',
      classification: 'heuristic',
      key: targetUrl,
      location: targetUrl,
      evidence: [
        referenceEvidence('Page', targetUrl),
        metricEvidence('Pages checked', String(pages.length)),
        metricEvidence('Contact links found', '0'),
      ],
      recommendation: 'Create a contact page with a form, phone number and address, and link to it from the main navigation and footer. Manual fix only: this auditor never modifies the website.',
    };
    return [finding];
  },
};
