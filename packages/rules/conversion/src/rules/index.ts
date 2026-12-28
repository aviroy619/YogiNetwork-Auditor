import type { AuditRule } from '@yoginetwork/contracts';
import { missingPrimaryCtaRule, ctaBelowFoldRule } from './cta-presence.js';
import { brokenCtaDestinationRule, ctaHiddenOnMobileRule } from './cta-links.js';
import { missingAccessibleContactMethodRule, missingBusinessContactInfoRule } from './contact-methods.js';
import { clickableWithoutDestinationRule } from './clickable.js';
import { excessiveFormFieldsRule } from './forms-length.js';
import { missingFormFieldLabelRule, missingRequiredIndicatorRule } from './forms-labels.js';
import { missingSubmitButtonRule } from './form-submit.js';
import { contactFormNotDiscoverableRule } from './contact-form-discovery.js';
import { horizontalOverflowRule } from './overflow.js';
import { smallTouchTargetsRule, overlappingInteractiveElementsRule } from './mobile-targets.js';
import { popupObstructingContentRule, stickyElementObstructingContentRule } from './obstructing.js';
import { missingPrivacyPolicyLinkRule } from './privacy.js';
import { missingTrustSignalsRule, missingPricingInformationRule } from './trust-pricing.js';

export {
  missingPrimaryCtaRule,
  ctaBelowFoldRule,
  brokenCtaDestinationRule,
  ctaHiddenOnMobileRule,
  missingAccessibleContactMethodRule,
  missingBusinessContactInfoRule,
  clickableWithoutDestinationRule,
  excessiveFormFieldsRule,
  missingFormFieldLabelRule,
  missingSubmitButtonRule,
  missingRequiredIndicatorRule,
  contactFormNotDiscoverableRule,
  horizontalOverflowRule,
  smallTouchTargetsRule,
  overlappingInteractiveElementsRule,
  popupObstructingContentRule,
  stickyElementObstructingContentRule,
  missingPrivacyPolicyLinkRule,
  missingTrustSignalsRule,
  missingPricingInformationRule,
};

/** All conversion rules in blueprint order, ready for an AuditEngine. */
export const conversionRules: readonly AuditRule[] = [
  missingPrimaryCtaRule,
  ctaBelowFoldRule,
  brokenCtaDestinationRule,
  missingAccessibleContactMethodRule,
  clickableWithoutDestinationRule,
  excessiveFormFieldsRule,
  missingFormFieldLabelRule,
  missingSubmitButtonRule,
  missingRequiredIndicatorRule,
  contactFormNotDiscoverableRule,
  horizontalOverflowRule,
  smallTouchTargetsRule,
  overlappingInteractiveElementsRule,
  ctaHiddenOnMobileRule,
  popupObstructingContentRule,
  stickyElementObstructingContentRule,
  missingBusinessContactInfoRule,
  missingPrivacyPolicyLinkRule,
  missingTrustSignalsRule,
  missingPricingInformationRule,
];
