import { describe, expect, it } from 'vitest';
import { missingPrivacyPolicyLinkRule, type ConversionPage, type FormEvidence } from '../src/index.js';
import { findingsFor, makeContactForm, makeData, makeField, makePage } from './fixtures.js';

const withForm = (form: FormEvidence, pageOverrides: Partial<ConversionPage> = {}) =>
  makeData({ pages: [makePage({ forms: [form], ...pageOverrides })] });

describe('conversion.missing-privacy-policy-link', () => {
  it('reports a personal-data form without a privacy link', async () => {
    const findings = await findingsFor(missingPrivacyPolicyLinkRule, withForm(
      makeContactForm({ privacyPolicyLinkPresent: false }),
    ));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('falls back to collected page links', async () => {
    const withoutPrivacy = await findingsFor(missingPrivacyPolicyLinkRule, withForm(
      makeContactForm({ privacyPolicyLinkPresent: undefined }),
      { links: [{ href: '/about', text: 'About' }] },
    ));
    expect(withoutPrivacy).toHaveLength(1);

    const withPrivacy = await findingsFor(missingPrivacyPolicyLinkRule, withForm(
      makeContactForm({ privacyPolicyLinkPresent: undefined }),
      { links: [{ href: '/privacy-policy', text: 'Privacy policy' }] },
    ));
    expect(withPrivacy).toEqual([]);
  });

  it('detects privacy links by text as well as by URL', async () => {
    const findings = await findingsFor(missingPrivacyPolicyLinkRule, withForm(
      makeContactForm({ privacyPolicyLinkPresent: undefined }),
      { links: [{ href: '/legal', text: 'Privacy' }] },
    ));
    expect(findings).toEqual([]);
  });

  it('does not report forms without personal data', async () => {
    const findings = await findingsFor(missingPrivacyPolicyLinkRule, withForm(
      makeContactForm({
        privacyPolicyLinkPresent: false,
        fields: [makeField({ name: 'message', type: 'textarea', collectsPersonalData: false })],
      }),
    ));
    expect(findings).toEqual([]);
  });

  it('does not report when neither privacy state nor links were collected', async () => {
    const findings = await findingsFor(missingPrivacyPolicyLinkRule, withForm(
      makeContactForm({ privacyPolicyLinkPresent: undefined }),
      { links: undefined },
    ));
    expect(findings).toEqual([]);
  });
});
