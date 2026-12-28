import type { AuditRule } from '@yoginetwork/contracts';
import {
  missingBusinessAddressRule,
  missingBusinessNameRule,
  missingBusinessPhoneRule,
} from './missing-business-info.js';
import {
  inconsistentBusinessAddressRule,
  inconsistentBusinessNameRule,
  inconsistentBusinessPhoneRule,
} from './inconsistent-business-info.js';
import { missingContactPageRule } from './contact-page.js';
import {
  incompleteLocalBusinessSchemaRule,
  missingLocalBusinessSchemaRule,
} from './schema-presence.js';
import { structuredDataMismatchRule } from './schema-mismatch.js';
import {
  inconsistentOpeningHoursRule,
  missingOpeningHoursRule,
} from './opening-hours.js';
import { missingMapsLinkRule } from './maps-link.js';
import { invalidClickToCallRule } from './click-to-call.js';
import { invalidWhatsappLinkRule } from './whatsapp-link.js';
import { missingTrustSignalsRule } from './trust-signals.js';
import { missingLocationTermsRule } from './service-area.js';

export {
  missingBusinessAddressRule,
  missingBusinessNameRule,
  missingBusinessPhoneRule,
  inconsistentBusinessAddressRule,
  inconsistentBusinessNameRule,
  inconsistentBusinessPhoneRule,
  missingContactPageRule,
  incompleteLocalBusinessSchemaRule,
  missingLocalBusinessSchemaRule,
  structuredDataMismatchRule,
  inconsistentOpeningHoursRule,
  missingOpeningHoursRule,
  missingMapsLinkRule,
  invalidClickToCallRule,
  invalidWhatsappLinkRule,
  missingTrustSignalsRule,
  missingLocationTermsRule,
};

/** All Local SEO rules, ready to be registered on an AuditEngine. */
export const localSeoRules: readonly AuditRule[] = [
  missingBusinessNameRule,
  missingBusinessAddressRule,
  missingBusinessPhoneRule,
  missingContactPageRule,
  inconsistentBusinessNameRule,
  inconsistentBusinessPhoneRule,
  inconsistentBusinessAddressRule,
  missingLocalBusinessSchemaRule,
  incompleteLocalBusinessSchemaRule,
  structuredDataMismatchRule,
  missingOpeningHoursRule,
  missingMapsLinkRule,
  invalidClickToCallRule,
  invalidWhatsappLinkRule,
  inconsistentOpeningHoursRule,
  missingTrustSignalsRule,
  missingLocationTermsRule,
];
