import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getLocalSeoData } from '../input.js';
import { formatAddressValue, isBlank, normalizePhone, normalizeWhitespace } from '../normalize.js';
import { selectPrimaryPages } from '../pages.js';
import { referenceEvidence, textEvidence } from '../evidence.js';

const MANUAL_NOTE = 'Manual fix only: this auditor never modifies the website.';

export const missingBusinessNameRule: AuditRule = {
  id: 'local-seo.missing-business-name',
  title: 'Missing business name',
  description: 'Primary pages should display the business name so people and search engines can identify the entity.',
  category: 'local-seo',
  defaultSeverity: 'high',
  tags: ['local-seo', 'business-info', 'nap'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of selectPrimaryPages(data.pages)) {
      if (page.businessName === undefined || !isBlank(page.businessName)) {
        continue;
      }
      findings.push({
        title: 'Business name not found on a primary page',
        description: `No business name was detected on ${page.url}. Visitors and search engines cannot confirm which business the page belongs to.`,
        confidence: 'high',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Business name', '(none detected)'),
        ],
        recommendation: `Show the business name in the header, footer or contact block. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

export const missingBusinessAddressRule: AuditRule = {
  id: 'local-seo.missing-business-address',
  title: 'Missing business address',
  description: 'Primary pages should show a physical business address so search engines and users can verify the location.',
  category: 'local-seo',
  defaultSeverity: 'high',
  tags: ['local-seo', 'business-info', 'nap'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of selectPrimaryPages(data.pages)) {
      if (page.address === undefined || !isBlank(formatAddressValue(page.address))) {
        continue;
      }
      findings.push({
        title: 'Business address not found on a primary page',
        description: `No physical business address was detected on ${page.url}. This weakens local relevance and makes the business harder to contact.`,
        confidence: 'high',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Business address', '(none detected)'),
        ],
        recommendation: `Add the complete address (street, city, region, postal code, country) to the footer or contact block. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

export const missingBusinessPhoneRule: AuditRule = {
  id: 'local-seo.missing-business-phone',
  title: 'Missing business phone number',
  description: 'Primary pages should expose a usable phone number for calls.',
  category: 'local-seo',
  defaultSeverity: 'medium',
  tags: ['local-seo', 'business-info', 'nap'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of selectPrimaryPages(data.pages)) {
      const phones = page.phones;
      if (phones === undefined) {
        continue;
      }
      const usable = phones === null
        ? []
        : phones.filter((phone) => normalizePhone(phone) !== undefined);
      if (usable.length > 0) {
        continue;
      }
      const unreadable = (phones ?? [])
        .map((phone) => normalizeWhitespace(phone))
        .filter((phone) => phone !== '');
      findings.push({
        title: 'No usable phone number found on a primary page',
        description: unreadable.length === 0
          ? `No phone number was found on ${page.url}.`
          : `Phone numbers on ${page.url} could not be recognized as valid numbers, so visitors may not be able to call.`,
        confidence: unreadable.length === 0 ? 'high' : 'medium',
        key: page.url,
        location: page.url,
        evidence: unreadable.length === 0
          ? [referenceEvidence('Page', page.url), textEvidence('Phone number', '(none detected)')]
          : [referenceEvidence('Page', page.url), textEvidence('Numbers found', unreadable.join(', '), 'Expected 7-15 digits per number.')],
        recommendation: `Display a valid phone number and link it with a correctly formatted tel: URL. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
