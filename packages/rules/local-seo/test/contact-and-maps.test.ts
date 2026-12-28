import { describe, expect, it } from 'vitest';
import type { AuditRule } from '@yoginetwork/contracts';
import {
  missingContactPageRule,
  missingMapsLinkRule,
  type LocalSeoPage,
} from '../src/index.js';
import { findingsFor, makeData, makePage } from './fixtures.js';

const evaluate = (rule: AuditRule, pages: readonly LocalSeoPage[]) =>
  findingsFor(rule, makeData({ pages }));

describe('local-seo.missing-contact-page', () => {
  it('reports a site without contact page, link or form', async () => {
    const page = makePage({
      url: 'https://acme.example/',
      hasContactForm: false,
      links: [{ href: '/', text: 'Home' }, { href: '/services', text: 'Services' }],
    });

    const findings = await evaluate(missingContactPageRule, [page]);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe('conversion');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('passes when a contact form was detected', async () => {
    expect(await evaluate(missingContactPageRule, [makePage({ links: null })])).toEqual([]);
  });

  it('passes when a contact page url exists', async () => {
    const page = makePage({
      url: 'https://acme.example/contact-us',
      hasContactForm: false,
      links: [],
    });
    expect(await evaluate(missingContactPageRule, [page])).toEqual([]);
  });

  it('passes when a contact link exists', async () => {
    const page = makePage({ hasContactForm: false, links: [{ href: '/get-in-touch', text: 'Get in touch' }] });
    expect(await evaluate(missingContactPageRule, [page])).toEqual([]);
  });

  it('does not report when nothing was collected (missing evidence)', async () => {
    const page = makePage({ links: undefined, hasContactForm: undefined });
    expect(await evaluate(missingContactPageRule, [page])).toEqual([]);
  });
});

describe('local-seo.missing-maps-link', () => {
  it('reports a missing directions link when an address is published', async () => {
    const page = makePage({ links: [{ href: '/contact', text: 'Contact us' }] });
    const findings = await evaluate(missingMapsLinkRule, [page]);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('low');
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('passes when a Google Maps link exists', async () => {
    expect(await evaluate(missingMapsLinkRule, [makePage()])).toEqual([]);
  });

  it('passes when a directions link text is detected', async () => {
    const page = makePage({ links: [{ href: '/store-finder', text: 'Get directions to our store' }] });
    expect(await evaluate(missingMapsLinkRule, [page])).toEqual([]);
  });

  it('does not require a directions link for online-only businesses', async () => {
    const page = makePage({ address: null, links: [{ href: '/contact', text: 'Contact' }] });
    expect(await evaluate(missingMapsLinkRule, [page])).toEqual([]);
  });

  it('does not report when links were not collected', async () => {
    expect(await evaluate(missingMapsLinkRule, [makePage({ links: undefined })])).toEqual([]);
  });
});
