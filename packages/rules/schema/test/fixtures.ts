import type { AuditReport, AuditRule, Finding } from '@yoginetwork/contracts';
import { AuditEngine } from '@yoginetwork/core';
import type { SchemaData, SchemaEntity, SchemaPage, SchemaSite } from '../src/index.js';

export function entity(overrides: Partial<SchemaEntity> = {}): SchemaEntity {
  return {
    types: ['Organization'],
    format: 'json-ld',
    context: 'https://schema.org',
    properties: {
      name: 'Acme Plumbing',
      url: 'https://acme.example/',
      logo: 'https://acme.example/logo.png',
      sameAs: ['https://www.linkedin.com/company/acme'],
      contactPoint: { '@type': 'ContactPoint', telephone: '+1-415-555-0100' },
    },
    blockIndex: 0,
    ...overrides,
  };
}

export function websiteEntity(overrides: Partial<SchemaEntity> = {}): SchemaEntity {
  return entity({
    types: ['WebSite'],
    properties: { name: 'Acme Plumbing', url: 'https://acme.example/' },
    ...overrides,
  });
}

export function productEntity(overrides: Partial<SchemaEntity> = {}): SchemaEntity {
  return entity({
    types: ['Product'],
    properties: {
      name: 'Acme Widget',
      image: 'https://acme.example/widget.jpg',
      offers: {
        '@type': 'Offer',
        price: '19.99',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      },
    },
    ...overrides,
  });
}

export function articleEntity(overrides: Partial<SchemaEntity> = {}): SchemaEntity {
  return entity({
    types: ['Article'],
    properties: {
      headline: 'How to fix a leaking tap',
      author: { '@type': 'Person', name: 'Jane Doe' },
      image: 'https://acme.example/leak.jpg',
      datePublished: '2026-01-02',
      dateModified: '2026-01-03',
    },
    ...overrides,
  });
}

export function offerEntity(overrides: Partial<SchemaEntity> = {}): SchemaEntity {
  return entity({
    types: ['Offer'],
    nested: true,
    properties: { price: '19.99', priceCurrency: 'USD' },
    ...overrides,
  });
}

export function breadcrumbEntity(overrides: Partial<SchemaEntity> = {}): SchemaEntity {
  return entity({
    types: ['BreadcrumbList'],
    properties: {
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://acme.example/' },
        { '@type': 'ListItem', position: 2, name: 'Services', item: 'https://acme.example/services' },
      ],
    },
    ...overrides,
  });
}

export function makePage(overrides: Partial<SchemaPage> = {}): SchemaPage {
  return {
    url: 'https://acme.example/',
    entities: [websiteEntity()],
    syntaxErrors: [],
    pageType: 'other',
    hasBreadcrumbNavigation: null,
    visible: null,
    ...overrides,
  };
}

export function makeData(overrides: Partial<SchemaData> = {}): SchemaData {
  return { pages: [makePage()], ...overrides };
}

export function withSite(site: SchemaSite, pageOverrides: Partial<SchemaPage> = {}): SchemaData {
  return makeData({ site, pages: [makePage(pageOverrides)] });
}

export async function runRule(rule: AuditRule, data: SchemaData): Promise<AuditReport> {
  const engine = new AuditEngine();
  engine.register(rule);
  return engine.run({ target: { url: 'https://acme.example/' }, data: { schema: data } });
}

export async function findingsFor(rule: AuditRule, data: SchemaData): Promise<Finding[]> {
  return (await runRule(rule, data)).findings;
}
