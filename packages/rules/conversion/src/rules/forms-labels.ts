import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { isBlank } from '../helpers.js';
import { MANUAL_NOTE, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 7: every form field needs a programmatic label. */
export const missingFormFieldLabelRule: AuditRule = {
  id: 'conversion.missing-form-field-label',
  title: 'Form field without a label',
  description: 'Form fields must have a label (or aria-label/aria-labelledby) so users know what to enter.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['conversion', 'forms', 'accessibility'],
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
      page.forms.forEach((form, formIndex) => {
        if (form.fields === undefined || form.fields === null) {
          return;
        }
        form.fields.forEach((field, fieldIndex) => {
          const labelled = !isBlank(field.label)
            || !isBlank(field.ariaLabel)
            || !isBlank(field.ariaLabelledBy);
          if (labelled) {
            return;
          }
          const hasPlaceholder = !isBlank(field.placeholder);
          findings.push({
            title: 'Form field has no label',
            description: `A field on the form on ${page.url} has no label${hasPlaceholder ? ' and relies only on its placeholder text, which disappears once typing starts' : ''}.`,
            confidence: hasPlaceholder ? 'medium' : 'high',
            classification: hasPlaceholder ? 'heuristic' : 'confirmed',
            key: `${page.url}#form-${formIndex + 1}-field-${fieldIndex + 1}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('Field name', field.name ?? field.id ?? '(unnamed)'),
              textEvidence('Input type', field.type ?? '(unknown)'),
              textEvidence('Placeholder', field.placeholder ?? '(none)'),
            ],
            recommendation: `Add a visible <label for="..."> or an aria-label to every field. Placeholders are not a substitute. ${MANUAL_NOTE}`,
          });
        });
      });
    }
    return findings;
  },
};

/** Rule 9: required fields should be marked visually and programmatically. */
export const missingRequiredIndicatorRule: AuditRule = {
  id: 'conversion.missing-required-field-indicator',
  title: 'Missing required-field indicator',
  description: 'Visitors should see which fields are required before submitting.',
  category: 'conversion',
  defaultSeverity: 'low',
  tags: ['conversion', 'forms', 'accessibility'],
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
      page.forms.forEach((form, formIndex) => {
        if (form.fields === undefined || form.fields === null) {
          return;
        }
        form.fields.forEach((field, fieldIndex) => {
          if (field.required !== true) {
            return;
          }
          if (field.ariaRequired === true) {
            return;
          }
          // Only a confirmed absence is reported; unknown indicator state is skipped.
          if (field.requiredIndicator !== false) {
            return;
          }
          findings.push({
            title: 'Required field is not marked as required',
            description: `The field "${field.name ?? field.id ?? '(unnamed)'}" on ${page.url} is required but shows no visible required indicator.`,
            confidence: 'medium',
            classification: 'heuristic',
            key: `${page.url}#form-${formIndex + 1}-required-${fieldIndex + 1}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('Field', field.name ?? field.id ?? '(unnamed)'),
              textEvidence('Required', 'true'),
              textEvidence('Required indicator', 'not found'),
            ],
            recommendation: `Mark required fields with an asterisk plus a short note, and keep the required attribute for assistive technology. ${MANUAL_NOTE}`,
          });
        });
      });
    }
    return findings;
  },
};
