import { describe, expect, it } from 'vitest';
import { collectHtmlEvidence } from '../src/index.js';
import { acmeReport } from './site.js';

const dataset = collectHtmlEvidence(acmeReport());
const page = (url: string) => {
  const found = dataset.pages.find((candidate) => candidate.url === url);
  if (found === undefined) {
    throw new Error(`Missing page ${url}`);
  }
  return found;
};

describe('structured data', () => {
  it('parses JSON-LD graphs, types and properties', () => {
    const home = page('https://acme.test/');
    const types = home.schema.entities?.flatMap((entity) => entity.types ?? []);
    expect(types).toEqual(expect.arrayContaining(['LocalBusiness', 'BreadcrumbList']));
    const business = home.schema.entities?.find((entity) => entity.types?.includes('LocalBusiness'));
    expect(business?.format).toBe('json-ld');
    expect(business?.context).toBe('https://schema.org');
    expect(business?.properties?.['telephone']).toBe('+1 555 010 0100');
    expect(home.schema.syntaxErrors).toEqual([]);
  });

  it('parses Microdata and RDFa scopes', () => {
    const about = page('https://acme.test/about');
    expect(about.details.structuredData.formatsFound).toEqual(expect.arrayContaining(['microdata', 'rdfa']));
    const microdata = about.schema.entities?.filter((entity) => entity.format === 'microdata') ?? [];
    expect(microdata.some((entity) => entity.types?.includes('LocalBusiness'))).toBe(true);
    expect(microdata.some((entity) => entity.types?.includes('PostalAddress') && entity.nested === true)).toBe(true);
    const rdfa = about.schema.entities?.filter((entity) => entity.format === 'rdfa') ?? [];
    expect(rdfa.some((entity) => entity.types?.includes('Organization'))).toBe(true);
  });

  it('reports JSON-LD syntax errors with a block index', () => {
    const html = '<html><head><script type="application/ld+json">{oops}</script></head><body><main><h1>Broken</h1></main></body></html>';
    const report = acmeReport();
    const brokenPage = { ...report.pages[0]!, url: 'https://acme.test/broken-schema', finalUrl: 'https://acme.test/broken-schema', html };
    const broken = collectHtmlEvidence({ ...report, pages: [brokenPage] });
    expect(broken.pages[0]?.schema.syntaxErrors?.[0]).toMatchObject({ format: 'json-ld', blockIndex: 0 });
  });
});

describe('business information and contact evidence', () => {
  it('extracts a consistent NAP profile from JSON-LD and visible content', () => {
    const home = page('https://acme.test/');
    expect(home.localSeo.businessName).toBe('Acme Plumbing');
    expect(home.localSeo.address).toMatchObject({
      streetAddress: '12 Main Street',
      addressLocality: 'Springfield',
      postalCode: '12345',
    });
    expect(home.localSeo.phones).toEqual(expect.arrayContaining(['+15550100100']));
    expect(home.localSeo.openingHours).toEqual([
      { day: 'monday', opens: '09:00', closes: '17:00' },
      { day: 'tuesday', opens: '09:00', closes: '17:00' },
    ]);
    expect(home.details.business.mapsLinks).toHaveLength(1);
    expect(home.details.business.whatsappLinks).toHaveLength(1);
    expect(home.localSeo.hasContactForm).toBe(false);
  });

  it('detects contact pages from internal links and forms from labels', () => {
    const home = page('https://acme.test/');
    expect(home.details.contact.contactPageUrls).toContain('https://acme.test/contact');
    const contact = page('https://acme.test/contact');
    expect(contact.details.contact.contactPageUrls.length).toBe(0);
    expect(contact.details.contact.hasContactForm).toBe(true);
    expect(contact.localSeo.hasContactForm).toBe(true);

    const form = contact.conversion.forms?.[0];
    expect(form?.purpose).toBe('contact');
    expect(form?.fields).toHaveLength(4);
    const nickname = form?.fields?.find((field) => field.name === 'nickname');
    expect(nickname?.label).toBeNull();
    expect(nickname?.placeholder).toBe('Nickname');
    const email = form?.fields?.find((field) => field.name === 'email');
    expect(email).toMatchObject({ label: 'Email', type: 'email', collectsPersonalData: true });
    const message = form?.fields?.find((field) => field.name === 'message');
    expect(message?.ariaLabel).toBe('Message');
    expect(form?.submitButton?.text).toBe('Send message');
    expect(form?.privacyPolicyLinkPresent).toBe(true);
    const name = form?.fields?.find((field) => field.name === 'name');
    expect(name).toMatchObject({ required: true, requiredIndicator: true });
  });

  it('derives CTA candidates without claiming visibility', () => {
    const home = page('https://acme.test/');
    const cta = home.details.ctas.find((entry) => entry.text === 'Book a plumber');
    expect(cta?.primary).toBe(true);
    expect(cta?.href).toBe('/contact');
    expect(cta?.visibility).toBeUndefined();
    expect(home.conversion.ctas?.[0]?.visibility).toBeUndefined();
    const contactButton = page('https://acme.test/contact').details.ctas
      .find((entry) => entry.text === 'Send message');
    expect(contactButton?.href).toBeNull();
  });
});
