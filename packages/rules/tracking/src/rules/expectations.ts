import type { AuditRule } from '@yoginetwork/contracts';
import type { TrackingConfig } from '../config.js';
import { getTrackingData } from '../input.js';
import {
  allTags,
  observedEventNames,
  providerIdsByType,
  resolveProviders,
} from '../tracking-helpers.js';
import {
  MANUAL_NOTE,
  UNOBSERVED_NOTE,
  metricEvidence,
  referenceEvidence,
  textEvidence,
  trackingStateMetadata,
} from '../evidence.js';

const ECOMMERCE_EVENTS = new Set([
  'purchase',
  'add_to_cart',
  'remove_from_cart',
  'begin_checkout',
  'add_payment_info',
  'view_item',
  'view_cart',
  'select_item',
  'view_item_list',
  'ecommerce_purchase',
]);

const FORM_EVENTS = new Set([
  'generate_lead',
  'form_submit',
  'form_submission',
  'lead',
  'submit_application',
  'contact',
]);

/** Rule 17: expected advertising conversion tags not detected. */
export function createMissingAdvertisingTagsRule(config: TrackingConfig): AuditRule {
  return {
    id: 'tracking.missing-advertising-conversion-tags',
    title: 'Expected advertising conversion tags not detected',
    description: 'Advertising conversion tags are only reported missing when the site explicitly expects them.',
    category: 'analytics',
    defaultSeverity: 'low',
    tags: ['tracking', 'advertising', 'expectations'],
    evaluate(context) {
      const data = getTrackingData(context);
      if (data === undefined || data.expectations?.advertisingConversionExpected !== true) {
        return [];
      }
      const providers = resolveProviders(config, data);
      const advertisingIds = providerIdsByType(providers, 'advertising');
      const detected = allTags(data.pages).some(({ tag }) => advertisingIds.has(tag.provider))
        || data.pages.some((page) => (page.requests ?? []).some(
          (request) => request.provider !== undefined
            && request.provider !== null
            && advertisingIds.has(request.provider),
        ));
      if (detected) {
        return [];
      }
      return [{
        title: 'No advertising conversion tag detected',
        description: 'The site declares advertising conversion tracking as expected, but none was detected in the observed scope.',
        classification: 'heuristic',
        confidence: 'medium',
        key: context.target.url,
        location: context.target.url,
        evidence: [
          referenceEvidence('Audited site', context.target.url),
          textEvidence('Expected providers', [...advertisingIds].join(', ')),
          metricEvidence('Pages observed', String(data.pages.length)),
        ],
        recommendation: `Verify conversion tracking if advertising is actually used; advertising tags are not required for every website. ${UNOBSERVED_NOTE} ${MANUAL_NOTE}`,
        metadata: trackingStateMetadata('unverified'),
      }];
    },
  };
}

function createEventExpectationRule(spec: {
  id: string;
  title: string;
  expectation: 'ecommerceExpected' | 'purchaseExpected' | 'formConversionExpected';
  label: string;
  names: Set<string>;
}): AuditRule {
  return {
    id: spec.id,
    title: spec.title,
    description: `Checks the supplied evidence for ${spec.label} event observations.`,
    category: 'analytics',
    defaultSeverity: 'low',
    tags: ['tracking', 'expectations', 'events'],
    evaluate(context) {
      const data = getTrackingData(context);
      if (data === undefined) {
        return [];
      }
      const expectations = data.expectations;
      if (expectations?.[spec.expectation] !== true) {
        return [];
      }
      const names = observedEventNames(data.pages).map((name) => name.trim().toLowerCase());
      const matched = names.some((name) => spec.names.has(name));
      if (matched) {
        return [];
      }
      return [{
        title: `Expected ${spec.label} event not observed`,
        description: `The site expects ${spec.label} tracking, but no matching event was observed in the supplied evidence.`,
        classification: 'heuristic',
        confidence: 'medium',
        key: context.target.url,
        location: context.target.url,
        evidence: [
          referenceEvidence('Audited site', context.target.url),
          textEvidence('Expected events', [...spec.names].join(', ')),
          metricEvidence('Observed events', String(names.length)),
        ],
        recommendation: `Verify the ${spec.label} flow in a controlled test before concluding tracking is broken. ${UNOBSERVED_NOTE} ${MANUAL_NOTE}`,
        metadata: trackingStateMetadata('unverified'),
      }];
    },
  };
}

/** Rule 18: expected ecommerce tracking not detected. */
export const missingEcommerceTrackingRule: AuditRule = createEventExpectationRule({
  id: 'tracking.missing-ecommerce-tracking',
  title: 'Expected ecommerce tracking not detected',
  expectation: 'ecommerceExpected',
  label: 'ecommerce',
  names: ECOMMERCE_EVENTS,
});

/** Rule 19: expected purchase event not observed. */
export const missingPurchaseEventRule: AuditRule = createEventExpectationRule({
  id: 'tracking.missing-purchase-event',
  title: 'Expected purchase event not observed',
  expectation: 'purchaseExpected',
  label: 'purchase',
  names: new Set(['purchase', 'ecommerce_purchase', 'order_complete']),
});

/** Rule 20: expected form conversion event not observed. */
export const missingFormConversionRule: AuditRule = createEventExpectationRule({
  id: 'tracking.missing-form-conversion-event',
  title: 'Expected form conversion event not observed',
  expectation: 'formConversionExpected',
  label: 'form conversion',
  names: FORM_EVENTS,
});
