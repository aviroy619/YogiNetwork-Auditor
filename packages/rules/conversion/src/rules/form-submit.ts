import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { MANUAL_NOTE, attributeEvidence, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 8: every form needs a visible, usable submit control. */
export const missingSubmitButtonRule: AuditRule = {
  id: 'conversion.missing-form-submit-button',
  title: 'Missing form submit button',
  description: 'A form without a visible submit button cannot be completed.',
  category: 'conversion',
  defaultSeverity: 'high',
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
        const submit = form.submitButton;
        if (submit === undefined) {
          return;
        }
        const missing = submit === null;
        const hidden = submit !== null && submit.visible === false;
        if (!missing && !hidden) {
          return;
        }
        findings.push({
          title: missing ? 'Form has no submit button' : 'Form submit button is not visible',
          description: missing
            ? `The form on ${page.url} has no submit button, so visitors cannot send it.`
            : `The submit button of the form on ${page.url} is hidden or not rendered, so visitors cannot send it.`,
          key: `${page.url}#form-submit-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            ...(form.selector !== undefined ? [attributeEvidence('Form selector', form.selector)] : []),
            textEvidence('Submit button', missing ? '(none)' : 'hidden'),
            ...(form.fields !== undefined && form.fields !== null
              ? [metricEvidence('Fields detected', String(form.fields.length))]
              : []),
          ],
          recommendation: `Add a visible submit button with a clear action label and test keyboard submission. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
