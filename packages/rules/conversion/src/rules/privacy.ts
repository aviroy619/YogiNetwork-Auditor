import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { collectsPersonalData, isPrivacyLink } from '../helpers.js';
import { MANUAL_NOTE, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 18: personal data collection requires a visible privacy policy link. */
export const missingPrivacyPolicyLinkRule: AuditRule = {
  id: 'conversion.missing-privacy-policy-link',
  title: 'Missing privacy policy link',
  description: 'Pages that collect personal data must link to a privacy policy.',
  category: 'conversion',
  defaultSeverity: 'high',
  tags: ['conversion', 'trust', 'privacy', 'forms'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.forms === undefined || page.forms === null) {
        continue;
      }
      page.forms.forEach((form, index) => {
        if (form.fields === undefined || form.fields === null) {
          return;
        }
        if (!form.fields.some((field) => collectsPersonalData(field))) {
          return;
        }
        let hasPrivacyLink: boolean | undefined;
        if (form.privacyPolicyLinkPresent !== undefined && form.privacyPolicyLinkPresent !== null) {
          hasPrivacyLink = form.privacyPolicyLinkPresent;
        } else if (page.links !== undefined && page.links !== null) {
          hasPrivacyLink = (page.links ?? []).some((link) => isPrivacyLink(link));
        }
        // Neither the form flag nor the page links were collected.
        if (hasPrivacyLink === undefined) {
          return;
        }
        if (hasPrivacyLink) {
          return;
        }
        findings.push({
          title: 'Personal data form without a privacy policy link',
          description: `The form on ${page.url} collects personal data but the page offers no visible privacy policy link.`,
          key: `${page.url}#privacy-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Form purpose', form.purpose ?? '(unknown)'),
            textEvidence('Fields collecting personal data', form.fields
              .filter((field) => collectsPersonalData(field))
              .map((field) => field.name ?? field.id ?? field.type ?? '(unnamed)')
              .join(', ')),
            textEvidence('Privacy policy link', 'not found'),
          ],
          recommendation: `Add a visible link to the privacy policy next to the submit button and inside the form consent text. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
