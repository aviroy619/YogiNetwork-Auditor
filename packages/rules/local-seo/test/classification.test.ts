import { describe, expect, it } from 'vitest';
import {
  inconsistentBusinessAddressRule,
  inconsistentBusinessNameRule,
  missingBusinessAddressRule,
  missingBusinessNameRule,
  missingContactPageRule,
  missingMapsLinkRule,
  structuredDataMismatchRule,
  type LocalSeoPage,
} from '../src/index.js';
import { ADDRESS, findingsFor, localBusinessJsonLd, makeData, makePage } from './fixtures.js';

const evaluate = (rule: Parameters<typeof findingsFor>[0], pages: LocalSeoPage[]) =>
  findingsFor(rule, makeData({ pages }));

describe('finding classification for local SEO rules', () => {
  it('marks the directions-link recommendation as a heuristic warning', async () => {
    const page = makePage({ links: [{ href: '/contact', text: 'Contact us' }] });
    const findings = await evaluate(missingMapsLinkRule, [page]);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('marks the missing contact page suggestion as heuristic', async () => {
    const page = makePage({
      hasContactForm: false,
      links: [{ href: '/', text: 'Home' }, { href: '/services', text: 'Services' }],
    });
    const findings = await evaluate(missingContactPageRule, [page]);

    expect(findings[0]?.classification).toBe('heuristic');
  });

  it('marks structured-data name variance as heuristic but keeps measured defects confirmed', async () => {
    const nameMismatch = await evaluate(structuredDataMismatchRule, [
      makePage({ jsonLd: localBusinessJsonLd({ name: 'Other Trading Name' }) }),
    ]);
    expect(nameMismatch).toHaveLength(1);
    expect(nameMismatch[0]?.classification).toBe('heuristic');

    const addressMismatch = await evaluate(structuredDataMismatchRule, [
      makePage({ address: { ...ADDRESS, streetAddress: '999 Other Road' } }),
    ]);
    expect(addressMismatch[0]?.classification).toBe('confirmed');
  });

  it('keeps missing NAP data and confirmed inconsistencies as issues', async () => {
    const missingName = await evaluate(missingBusinessNameRule, [makePage({ businessName: null })]);
    expect(missingName[0]?.classification).toBe('confirmed');

    const missingAddress = await evaluate(missingBusinessAddressRule, [makePage({ address: null })]);
    expect(missingAddress[0]?.classification).toBe('confirmed');

    const inconsistent = await evaluate(inconsistentBusinessNameRule, [
      makePage({ url: 'https://acme.example/' }),
      makePage({ url: 'https://acme.example/about', isPrimary: false, businessName: 'Different Co' }),
    ]);
    expect(inconsistent[0]?.classification).toBe('confirmed');

    const inconsistentAddress = await evaluate(inconsistentBusinessAddressRule, [
      makePage({ url: 'https://acme.example/' }),
      makePage({ url: 'https://acme.example/about', isPrimary: false, address: { ...ADDRESS, addressLocality: 'Shelbyville' } }),
    ]);
    expect(inconsistentAddress[0]?.classification).toBe('confirmed');
  });
});
