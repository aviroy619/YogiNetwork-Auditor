import type { AuditReport, AuditRule, Finding } from '@yoginetwork/contracts';
import { AuditEngine } from '@yoginetwork/core';
import type {
  ConversionData,
  ConversionPage,
  CtaEvidence,
  FormEvidence,
  FormFieldEvidence,
  InteractiveElementEvidence,
  LinkEvidence,
} from '../src/index.js';

export const HEALTHY_LINKS: readonly LinkEvidence[] = [
  { href: '/contact', text: 'Contact' },
  { href: 'tel:+14155550100', text: 'Call us' },
  { href: '/privacy-policy', text: 'Privacy policy' },
];

export function makeCta(overrides: Partial<CtaEvidence> = {}): CtaEvidence {
  return {
    selector: '#hero-cta',
    text: 'Get a quote',
    href: '/quote',
    primary: true,
    destination: { href: '/quote', status: 'ok', statusCode: 200 },
    visibility: {
      desktop: { visible: true, inViewport: true, rect: { x: 24, y: 180, width: 220, height: 48 } },
      mobile: { visible: true, inViewport: true, rect: { x: 16, y: 260, width: 200, height: 48 } },
    },
    ...overrides,
  };
}

export function makeField(overrides: Partial<FormFieldEvidence> = {}): FormFieldEvidence {
  return {
    name: 'email',
    type: 'email',
    label: 'Email',
    required: true,
    ariaRequired: true,
    requiredIndicator: true,
    ...overrides,
  };
}

export function makeContactForm(overrides: Partial<FormEvidence> = {}): FormEvidence {
  return {
    selector: '#contact-form',
    purpose: 'contact',
    fields: [makeField(), makeField({ name: 'message', type: 'textarea', label: 'Message', required: false })],
    submitButton: { text: 'Send', visible: true },
    privacyPolicyLinkPresent: true,
    ...overrides,
  };
}

export function makeInteractive(overrides: Partial<InteractiveElementEvidence> = {}): InteractiveElementEvidence {
  return {
    selector: '#hero-cta',
    text: 'Get a quote',
    href: '/quote',
    rect: { x: 16, y: 260, width: 200, height: 48 },
    visible: true,
    ...overrides,
  };
}

export function makePage(overrides: Partial<ConversionPage> = {}): ConversionPage {
  return {
    url: 'https://acme.example/',
    isPrimary: true,
    pageType: 'commercial',
    ctas: [makeCta()],
    links: HEALTHY_LINKS,
    clickableElements: [{ selector: '#hero-cta', text: 'Get a quote', href: '/quote', hasHandler: false }],
    contact: {
      phones: ['+1 415 555 0100'],
      emails: ['hello@acme.example'],
      address: '123 Main Street, Springfield',
      contactLinks: HEALTHY_LINKS,
    },
    forms: [makeContactForm()],
    viewports: [
      {
        name: 'desktop',
        width: 1280,
        height: 800,
        horizontalOverflowPx: 0,
        interactiveElements: [makeInteractive({ rect: { x: 24, y: 180, width: 220, height: 48 } })],
      },
      {
        name: 'mobile',
        width: 390,
        height: 844,
        horizontalOverflowPx: 0,
        interactiveElements: [makeInteractive()],
      },
    ],
    popups: [],
    stickyElements: [],
    trustSignals: { reviews: true },
    pricing: { hasPrices: true, priceCount: 3 },
    ...overrides,
  };
}

export function makeData(overrides: Partial<ConversionData> = {}): ConversionData {
  return {
    pages: [makePage()],
    businessContact: {
      phones: ['+1 415 555 0100'],
      emails: ['hello@acme.example'],
      address: '123 Main Street, Springfield',
    },
    contactFormPageUrl: '/contact',
    ...overrides,
  };
}

export async function runRule(rule: AuditRule, data: ConversionData): Promise<AuditReport> {
  const engine = new AuditEngine();
  engine.register(rule);
  return engine.run({ target: { url: 'https://acme.example/' }, data: { conversion: data } });
}

export async function findingsFor(rule: AuditRule, data: ConversionData): Promise<Finding[]> {
  return (await runRule(rule, data)).findings;
}
