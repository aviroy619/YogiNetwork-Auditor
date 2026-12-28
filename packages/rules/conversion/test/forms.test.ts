import { describe, expect, it } from 'vitest';
import {
  excessiveFormFieldsRule,
  missingFormFieldLabelRule,
  missingRequiredIndicatorRule,
  missingSubmitButtonRule,
  type ConversionPage,
  type FormEvidence,
} from '../src/index.js';
import { findingsFor, makeContactForm, makeData, makeField, makePage } from './fixtures.js';

const withForm = (form: FormEvidence, pageOverrides: Partial<ConversionPage> = {}) =>
  makeData({ pages: [makePage({ forms: [form], ...pageOverrides })] });

const manyFields = (count: number) =>
  Array.from({ length: count }, (_, index) => makeField({ name: `field-${index + 1}`, label: `Field ${index + 1}` }));

describe('conversion.excessive-form-fields', () => {
  it('reports a contact form above the field threshold', async () => {
    const findings = await findingsFor(excessiveFormFieldsRule, withForm(makeContactForm({ fields: manyFields(9) })));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('passes a short contact form', async () => {
    expect(await findingsFor(excessiveFormFieldsRule, withForm(makeContactForm()))).toEqual([]);
  });

  it('does not judge forms whose purpose is not contact', async () => {
    const findings = await findingsFor(excessiveFormFieldsRule, withForm(
      makeContactForm({ purpose: 'checkout', fields: manyFields(20) }),
    ));
    expect(findings).toEqual([]);
  });

  it('does not report when fields were not collected', async () => {
    expect(await findingsFor(excessiveFormFieldsRule, withForm(makeContactForm({ fields: undefined })))).toEqual([]);
  });
});

describe('conversion.missing-form-field-label', () => {
  it('reports an unlabelled field with high confidence', async () => {
    const findings = await findingsFor(missingFormFieldLabelRule, withForm(
      makeContactForm({ fields: [makeField({ label: null, ariaLabel: null, ariaLabelledBy: null })] }),
    ));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('is heuristic when only a placeholder is present', async () => {
    const findings = await findingsFor(missingFormFieldLabelRule, withForm(
      makeContactForm({ fields: [makeField({ label: null, placeholder: 'Your email' })] }),
    ));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('passes aria-labelled fields and reports nothing without field data', async () => {
    expect(await findingsFor(missingFormFieldLabelRule, withForm(makeContactForm()))).toEqual([]);
    expect(await findingsFor(missingFormFieldLabelRule, withForm(makeContactForm({ fields: undefined })))).toEqual([]);
  });
});

describe('conversion.missing-form-submit-button', () => {
  it('reports a form without a submit button', async () => {
    const findings = await findingsFor(missingSubmitButtonRule, withForm(makeContactForm({ submitButton: null })));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('reports a hidden submit button', async () => {
    const findings = await findingsFor(missingSubmitButtonRule, withForm(
      makeContactForm({ submitButton: { text: 'Send', visible: false } }),
    ));
    expect(findings).toHaveLength(1);
  });

  it('passes a visible submit button and skips uncollected state', async () => {
    expect(await findingsFor(missingSubmitButtonRule, withForm(makeContactForm()))).toEqual([]);
    expect(await findingsFor(missingSubmitButtonRule, withForm(makeContactForm({ submitButton: undefined })))).toEqual([]);
  });
});

describe('conversion.missing-required-field-indicator', () => {
  it('reports a required field with a confirmed missing indicator', async () => {
    const findings = await findingsFor(missingRequiredIndicatorRule, withForm(
      makeContactForm({ fields: [makeField({ required: true, requiredIndicator: false, ariaRequired: undefined })] }),
    ));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('low');
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('passes aria-required fields, marked fields and unknown indicator state', async () => {
    expect(await findingsFor(missingRequiredIndicatorRule, withForm(makeContactForm()))).toEqual([]);
    expect(await findingsFor(missingRequiredIndicatorRule, withForm(
      makeContactForm({ fields: [makeField({ required: true, requiredIndicator: true, ariaRequired: false })] }),
    ))).toEqual([]);
    expect(await findingsFor(missingRequiredIndicatorRule, withForm(
      makeContactForm({ fields: [makeField({ required: true, requiredIndicator: undefined, ariaRequired: undefined })] }),
    ))).toEqual([]);
  });

  it('ignores optional fields', async () => {
    const findings = await findingsFor(missingRequiredIndicatorRule, withForm(
      makeContactForm({ fields: [makeField({ required: false, requiredIndicator: false })] }),
    ));
    expect(findings).toEqual([]);
  });
});
