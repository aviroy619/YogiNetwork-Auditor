import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { MAX_CONTACT_FORM_FIELDS } from '../config.js';
import { MANUAL_NOTE, attributeEvidence, metricEvidence, referenceEvidence } from '../evidence.js';

/** Rule 6: contact forms should not ask for more than necessary (heuristic). */
export const excessiveFormFieldsRule: AuditRule = {
  id: 'conversion.excessive-form-fields',
  title: 'Excessive form fields',
  description: 'Long contact forms reduce completion rates; only ask for what is needed.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['conversion', 'forms'],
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
        if (form.purpose !== 'contact') {
          return;
        }
        if (form.fields === undefined || form.fields === null) {
          return;
        }
        if (form.fields.length <= MAX_CONTACT_FORM_FIELDS) {
          return;
        }
        findings.push({
          title: 'Contact form has too many fields',
          description: `The contact form on ${page.url} has ${form.fields.length} fields, above the recommended maximum of ${MAX_CONTACT_FORM_FIELDS}, which increases abandonment.`,
          confidence: 'medium',
          classification: 'heuristic',
          key: `${page.url}#form-fields-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Fields detected', String(form.fields.length)),
            metricEvidence('Recommended maximum', String(MAX_CONTACT_FORM_FIELDS)),
            ...(form.selector !== undefined ? [attributeEvidence('Form selector', form.selector)] : []),
          ],
          recommendation: `Remove optional fields and split long forms into steps. Required: name, a reply address and the message. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
