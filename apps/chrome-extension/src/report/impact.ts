/**
 * Customer-facing explanation for a rule, shown next to the finding. Describes the effect on the
 * business; it does not replace the rule's evidence or its classification.
 */
const BUSINESS_IMPACT: Readonly<Record<string, string>> = {
  'local-seo.invalid-click-to-call': 'Mobile customers may not be able to call the business with one tap.',
  'local-seo.invalid-whatsapp-link': 'Customers who tap the WhatsApp link may not reach the business.',
  'local-seo.missing-contact-page': 'Customers have no dedicated page to find contact details.',
  'local-seo.missing-maps-link': 'Customers may not find a route to the business easily.',
  'local-seo.missing-business-name': 'Customers and search engines may not clearly identify the business.',
  'local-seo.missing-business-address': 'Customers may not know where the business is located.',
  'local-seo.missing-business-phone': 'Customers have no phone number to call from this page.',
  'local-seo.missing-opening-hours': 'Customers cannot tell when the business is open.',
  'local-seo.inconsistent-opening-hours': 'Customers may arrive when the business is closed.',
  'local-seo.inconsistent-business-name': 'Customers and search engines may see conflicting business names.',
  'local-seo.inconsistent-business-phone': 'Customers may call a number that differs from the one shown elsewhere.',
  'local-seo.inconsistent-business-address': 'Customers may be sent to the wrong address.',
  'local-seo.structured-data-mismatch': 'Search engines may receive business details that differ from the page.',
  'local-seo.missing-localbusiness-schema': 'Search engines have less structured information about the business.',
  'local-seo.incomplete-localbusiness-schema': 'Search engines have only part of the business structured information.',
  'local-seo.missing-trust-signals': 'Visitors see little evidence from other customers that the business can be trusted.',
  'local-seo.missing-location-terms': 'Customers and search engines may not see which area the business serves.',
};

/** Returns the business-impact sentence for a rule, or null when none is defined. */
export function businessImpactFor(ruleId: string): string | null {
  return BUSINESS_IMPACT[ruleId] ?? null;
}
