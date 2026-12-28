import { describe, expect, it } from 'vitest';
import type { AuditRule } from '@yoginetwork/contracts';
import {
  clickableWithoutDestinationRule,
  excessiveFormFieldsRule,
  missingFormFieldLabelRule,
  missingPrimaryCtaRule,
  missingRequiredIndicatorRule,
  missingTrustSignalsRule,
  type ConversionPage,
} from '../src/index.js';
import { findingsFor, makeContactForm, makeCta, makeData, makeField, makePage } from './fixtures.js';

const evaluate = (rule: AuditRule, pages: ConversionPage[]) => findingsFor(rule, makeData({ pages }));

describe('finding classification for conversion rules', () => {
  it('distinguishes a missing CTA (confirmed) from no primary CTA (heuristic)', async () => {
    const missing = await evaluate(missingPrimaryCtaRule, [makePage({ ctas: [] })]);
    expect(missing[0]?.classification).toBe('confirmed');

    const noPrimary = await evaluate(missingPrimaryCtaRule, [makePage({ ctas: [makeCta({ primary: false })] })]);
    expect(noPrimary[0]?.classification).toBe('heuristic');
  });

  it('marks placeholder clickables as confirmed only when no handler was observed', async () => {
    const confirmed = await evaluate(clickableWithoutDestinationRule, [
      makePage({ clickableElements: [{ href: '#', text: 'Go', hasHandler: false }] }),
    ]);
    expect(confirmed[0]?.classification).toBe('confirmed');

    const heuristic = await evaluate(clickableWithoutDestinationRule, [
      makePage({ clickableElements: [{ href: '#', text: 'Go' }] }),
    ]);
    expect(heuristic[0]?.classification).toBe('heuristic');
  });

  it('marks placeholder-only field labels and required indicators as heuristic', async () => {
    const placeholderOnly = makeContactForm({
      fields: [makeField({ label: null, placeholder: 'Your email' })],
    });
    const labelFindings = await evaluate(missingFormFieldLabelRule, [makePage({ forms: [placeholderOnly] })]);
    expect(labelFindings[0]?.classification).toBe('heuristic');

    const noLabel = await evaluate(missingFormFieldLabelRule, [
      makePage({ forms: [makeContactForm({ fields: [makeField({ label: null })] })] }),
    ]);
    expect(noLabel[0]?.classification).toBe('confirmed');

    const indicator = await evaluate(missingRequiredIndicatorRule, [
      makePage({
        forms: [makeContactForm({
          fields: [makeField({ required: true, requiredIndicator: false, ariaRequired: undefined })],
        })],
      }),
    ]);
    expect(indicator[0]?.classification).toBe('heuristic');
  });

  it('keeps layout and trust thresholds classified as heuristic', async () => {
    const fields = await evaluate(excessiveFormFieldsRule, [
      makePage({
        forms: [makeContactForm({
          fields: Array.from({ length: 9 }, (_, index) => makeField({ name: `f-${index}`, label: `F${index}` })),
        })],
      }),
    ]);
    expect(fields[0]?.classification).toBe('heuristic');

    const trust = await evaluate(missingTrustSignalsRule, [makePage({ trustSignals: { reviews: false } })]);
    expect(trust[0]?.classification).toBe('heuristic');
  });
});
