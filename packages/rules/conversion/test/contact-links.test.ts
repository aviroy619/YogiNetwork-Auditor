import { describe, expect, it } from 'vitest';
import {
  clickableWithoutDestinationRule,
  contactFormNotDiscoverableRule,
  missingAccessibleContactMethodRule,
  type ConversionPage,
} from '../src/index.js';
import { findingsFor, makeData, makePage } from './fixtures.js';

const withPage = (overrides: Partial<ConversionPage>) => makeData({ pages: [makePage(overrides)] });

describe('conversion.missing-accessible-contact-method', () => {
  it('reports a commercial page without clickable contact methods', async () => {
    const findings = await findingsFor(missingAccessibleContactMethodRule, withPage({
      contact: { phones: ['+1 415 555 0100'], emails: [], address: null, contactLinks: [] },
      links: [],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('reports when links exist but none is a tel, mailto or contact link', async () => {
    const findings = await findingsFor(missingAccessibleContactMethodRule, withPage({
      contact: null,
      links: [{ href: '/about', text: 'About us' }, { href: '/blog', text: 'Blog' }],
    }));
    expect(findings).toHaveLength(1);
  });

  it('passes with a tel, mailto or contact link', async () => {
    expect(await findingsFor(missingAccessibleContactMethodRule, withPage({}))).toEqual([]);
    expect(await findingsFor(missingAccessibleContactMethodRule, withPage({
      contact: null,
      links: [{ href: 'mailto:hello@acme.example', text: 'Email us' }],
    }))).toEqual([]);
  });

  it('does not assume contact requirements outside commercial pages', async () => {
    const findings = await findingsFor(missingAccessibleContactMethodRule, withPage({
      pageType: 'content',
      contact: null,
      links: [],
    }));
    expect(findings).toEqual([]);
  });

  it('does not report when nothing was collected', async () => {
    const findings = await findingsFor(missingAccessibleContactMethodRule, withPage({
      contact: undefined,
      links: undefined,
    }));
    expect(findings).toEqual([]);
  });
});

describe('conversion.clickable-without-destination', () => {
  it('reports a clickable element with a placeholder href and no handler', async () => {
    const findings = await findingsFor(clickableWithoutDestinationRule, withPage({
      clickableElements: [{ selector: '.card', text: 'Read more', href: '#', hasHandler: false }],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('is heuristic when the click handler state is unknown', async () => {
    const findings = await findingsFor(clickableWithoutDestinationRule, withPage({
      clickableElements: [{ selector: '.card', text: 'Read more', href: 'javascript:void(0)' }],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.confidence).toBe('low');
  });

  it('passes real links, handler-backed elements and disabled controls', async () => {
    expect(await findingsFor(clickableWithoutDestinationRule, withPage({}))).toEqual([]);
    expect(await findingsFor(clickableWithoutDestinationRule, withPage({
      clickableElements: [
        { selector: '.modal', text: 'Open', href: '#', hasHandler: true },
        { selector: '.disabled', text: 'Disabled', href: null, disabled: true },
      ],
    }))).toEqual([]);
  });

  it('does not report when clickable elements were not collected', async () => {
    expect(await findingsFor(clickableWithoutDestinationRule, withPage({ clickableElements: undefined }))).toEqual([]);
  });
});

describe('conversion.contact-form-not-discoverable', () => {
  it('reports a contact form page that is not linked anywhere', async () => {
    const data = makeData({
      contactFormPageUrl: 'https://acme.example/contact',
      pages: [makePage({ links: [{ href: '/about', text: 'About' }] })],
    });

    const findings = await findingsFor(contactFormNotDiscoverableRule, data);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.evidence.some((item) => item.value === 'https://acme.example/contact')).toBe(true);
  });

  it('passes when a contact link points to the form page', async () => {
    const data = makeData({
      contactFormPageUrl: 'https://acme.example/contact',
      pages: [makePage({ links: [{ href: '/contact', text: 'Get in touch' }] })],
    });
    expect(await findingsFor(contactFormNotDiscoverableRule, data)).toEqual([]);
  });

  it('passes when the form lives on the primary page', async () => {
    const data = makeData({ contactFormPageUrl: 'https://acme.example/' });
    expect(await findingsFor(contactFormNotDiscoverableRule, data)).toEqual([]);
  });

  it('does not report without a known form page or collected links', async () => {
    expect(await findingsFor(contactFormNotDiscoverableRule, makeData({ contactFormPageUrl: null }))).toEqual([]);
    const noLinks = makeData({
      contactFormPageUrl: 'https://acme.example/contact',
      pages: [makePage({ links: undefined })],
    });
    expect(await findingsFor(contactFormNotDiscoverableRule, noLinks)).toEqual([]);
  });
});
