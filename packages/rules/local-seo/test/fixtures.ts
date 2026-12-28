import type { AuditReport, AuditRule, Finding } from '@yoginetwork/contracts';
import { AuditEngine } from '@yoginetwork/core';
import type {
  BusinessAddress,
  LocalSeoData,
  LocalSeoPage,
  OpeningHoursPeriod,
  PageLink,
} from '../src/index.js';

export const ADDRESS: BusinessAddress = {
  streetAddress: '123 Main Street',
  addressLocality: 'Springfield',
  addressRegion: 'IL',
  postalCode: '62701',
  addressCountry: 'US',
};

export const PHONE = '+1 415 555 0100';

export const HOURS: OpeningHoursPeriod[] = [
  { day: 'monday', opens: '09:00', closes: '17:00' },
  { day: 'tuesday', opens: '09:00', closes: '17:00' },
];

export const HEALTHY_LINKS: PageLink[] = [
  { href: '/contact', text: 'Contact us' },
  { href: 'tel:+14155550100', text: 'Call us' },
  { href: 'https://wa.me/14155550100', text: 'WhatsApp' },
  { href: 'https://maps.google.com/?q=123+Main+Street', text: 'Get directions' },
];

export function localBusinessJsonLd(overrides: Record<string, unknown> = {}): unknown[] {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: 'Acme Plumbing',
      telephone: PHONE,
      address: { '@type': 'PostalAddress', ...ADDRESS },
      openingHoursSpecification: [
        {
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: ['Monday', 'Tuesday'],
          opens: '09:00',
          closes: '17:00',
        },
      ],
      ...overrides,
    },
  ];
}

/** Healthy single page: every local SEO rule should pass on it. */
export function makePage(overrides: Partial<LocalSeoPage> = {}): LocalSeoPage {
  return {
    url: 'https://acme.example/',
    isPrimary: true,
    businessName: 'Acme Plumbing',
    address: ADDRESS,
    phones: [PHONE],
    links: HEALTHY_LINKS,
    jsonLd: localBusinessJsonLd(),
    openingHours: HOURS,
    hasContactForm: true,
    ...overrides,
  };
}

export function makeData(
  overrides: Partial<LocalSeoData> & { pages: readonly LocalSeoPage[] },
): LocalSeoData {
  return { business: null, ...overrides };
}

export async function runRule(rule: AuditRule, data: LocalSeoData): Promise<AuditReport> {
  const engine = new AuditEngine();
  engine.register(rule);
  return engine.run({ target: { url: 'https://acme.example/' }, data: { localSeo: data } });
}

export async function findingsFor(rule: AuditRule, data: LocalSeoData): Promise<Finding[]> {
  return (await runRule(rule, data)).findings;
}
