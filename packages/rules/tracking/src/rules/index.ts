import type { AuditRule } from '@yoginetwork/contracts';
import { type TrackingConfig, resolveTrackingConfig } from '../config.js';
import { createNoAnalyticsRule } from './analytics-presence.js';
import {
  duplicateGa4Rule,
  duplicateGtmRule,
  duplicateMetaPixelRule,
} from './duplicates.js';
import { createInvalidIdentifierRule, legacyUniversalAnalyticsRule } from './identifier-format.js';
import { inconsistentIdentifiersRule, missingExpectedTagsRule } from './consistency.js';
import { failedTrackingScriptsRule, trackingRequestErrorsRule } from './requests.js';
import { createDuplicateConversionsRule, createDuplicatePageviewsRule } from './events.js';
import {
  inconsistentConsentStateRule,
} from './consent-state.js';
import {
  missingConsentInterfaceRule,
  trackingBeforeConsentRule,
} from './consent-interface.js';
import { piiInPayloadsRule } from './pii.js';
import {
  createMissingAdvertisingTagsRule,
  missingEcommerceTrackingRule,
  missingFormConversionRule,
  missingPurchaseEventRule,
} from './expectations.js';

export {
  duplicateGa4Rule,
  duplicateGtmRule,
  duplicateMetaPixelRule,
  legacyUniversalAnalyticsRule,
  inconsistentIdentifiersRule,
  missingExpectedTagsRule,
  failedTrackingScriptsRule,
  trackingRequestErrorsRule,
  missingConsentInterfaceRule,
  trackingBeforeConsentRule,
  inconsistentConsentStateRule,
  piiInPayloadsRule,
  missingEcommerceTrackingRule,
  missingPurchaseEventRule,
  missingFormConversionRule,
  createNoAnalyticsRule,
  createInvalidIdentifierRule,
  createDuplicatePageviewsRule,
  createDuplicateConversionsRule,
  createMissingAdvertisingTagsRule,
};

/** Builds all 20 tracking rules with the resolved provider catalogue. */
export function createTrackingRules(overrides: Partial<TrackingConfig> = {}): AuditRule[] {
  const config = resolveTrackingConfig(overrides);
  return [
    createNoAnalyticsRule(config),
    duplicateGa4Rule,
    duplicateGtmRule,
    duplicateMetaPixelRule,
    createInvalidIdentifierRule(config),
    legacyUniversalAnalyticsRule,
    failedTrackingScriptsRule,
    trackingRequestErrorsRule,
    inconsistentIdentifiersRule,
    missingExpectedTagsRule,
    createDuplicatePageviewsRule(config),
    createDuplicateConversionsRule(config),
    missingConsentInterfaceRule,
    trackingBeforeConsentRule,
    inconsistentConsentStateRule,
    piiInPayloadsRule,
    createMissingAdvertisingTagsRule(config),
    missingEcommerceTrackingRule,
    missingPurchaseEventRule,
    missingFormConversionRule,
  ];
}

/** Default tracking rules. */
export const trackingRules: readonly AuditRule[] = createTrackingRules();
