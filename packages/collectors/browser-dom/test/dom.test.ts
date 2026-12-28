// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { collectBrowserDomEvidence } from '../src/index.js';
import { EMPTY_CONTENT_FIXTURE, INVALID_JSON_LD_FIXTURE, NO_MAIN_BODY_FIXTURE } from './fixtures.js';
import { prepareFixture } from './setup.js';

const viewport = { name: 'mobile' as const, width: 390, height: 844, isMobile: true };
const collect = () => collectBrowserDomEvidence({ viewport });

describe('browser DOM evidence extraction', () => {
  beforeEach(() => prepareFixture());

  it('captures rendered content, headings, links and business information', () => {
    const evidence = collect();
    expect(evidence.title).toBe('Acme Plumbing');
    expect(evidence.meta.language).toBe('en');
    expect(evidence.mainContent.selector).toBe('#main');
    expect(evidence.mainContent.text).toContain('Emergency plumbing');
    expect(evidence.headings[0]).toMatchObject({ level: 1, text: 'Emergency plumbing in Springfield', visible: true });
    const about = evidence.links.find((link) => link.href === '/about');
    expect(about?.internal).toBe(true);
    expect(about?.visible).toBe(true);
    expect(evidence.business.names).toContain('Acme Plumbing');
    expect(evidence.business.phones).toEqual(expect.arrayContaining(['+15550100100']));
    expect(evidence.business.addresses.join(' ')).toContain('12 Main Street');
    expect(evidence.business.hoursRaw.length).toBeGreaterThan(0);
    expect(evidence.business.telLinks).toHaveLength(1);
    expect(evidence.business.whatsappLinks).toHaveLength(1);
    expect(evidence.business.mapsLinks).toHaveLength(1);
    expect(evidence.structuredData.types).toContain('LocalBusiness');
    expect(evidence.bodyText).toContain('We use cookies');
  });

  it('measures CTA visibility per viewport without clicking', () => {
    const evidence = collect();
    const primary = evidence.ctas.find((cta) => cta.text === 'Book a plumber');
    expect(primary).toMatchObject({ primary: true, visible: true, inViewport: true });
    const secondary = evidence.ctas.find((cta) => cta.text === 'Get a quote');
    expect(secondary).toMatchObject({ visible: true, inViewport: false });
    expect(primary?.rect).toEqual({ x: 10, y: 200, width: 140, height: 44 });
  });

  it('measures overflow, interactive sizes and overlaps', () => {
    const evidence = collect();
    expect(evidence.document.horizontalOverflowPx).toBe(40);
    const tiny = evidence.interactiveElements.find((element) => element.selector === '#tiny-link');
    expect(tiny?.rect).toMatchObject({ width: 20, height: 20 });
    expect(evidence.overlaps.some((overlap) => overlap.ratio > 0.5)).toBe(true);
  });

  it('captures popups, sticky elements and consent without dismissing them', () => {
    let clicks = 0;
    const listener = () => {
      clicks += 1;
    };
    document.addEventListener('click', listener);
    const evidence = collect();
    document.removeEventListener('click', listener);

    expect(clicks).toBe(0);
    expect(evidence.popups.find((popup) => popup.kind === 'cookie')).toBeDefined();
    expect(evidence.popups.find((popup) => popup.kind === 'promo')?.coversPrimaryContent).toBe(true);
    const header = evidence.stickyElements.find((sticky) => sticky.kind === 'header');
    expect(header).toMatchObject({ position: 'fixed', heightPx: 60, coversContent: false, coversControls: false });
    expect(evidence.consent.detected).toBe(true);
    expect(evidence.consent.recorded).toBe('unknown');
    expect(evidence.consent.controls.map((control) => control.kind)).toEqual(expect.arrayContaining(['accept', 'reject']));
  });

  it('captures form structure and accessible names', () => {
    const evidence = collect();
    const form = evidence.forms[0];
    expect(form?.purpose).toBe('contact');
    expect(form?.privacyPolicyLinkPresent).toBe(true);
    expect(form?.submitButton?.text).toBe('Send message');
    expect(form?.submitButton?.visible).toBe(true);
    const email = form?.fields.find((field) => field.name === 'email');
    expect(email).toMatchObject({ type: 'email', label: 'Email address *', required: true, visible: true });
    const message = form?.fields.find((field) => field.name === 'message');
    expect(message?.accessibleName).toBe('Message');
    const nickname = form?.fields.find((field) => field.name === 'nickname');
    expect(nickname?.label).toBeNull();
    expect(nickname?.placeholder).toBe('Nickname');
  });

  it('captures rendered image dimensions and loading state', () => {
    const evidence = collect();
    const logo = evidence.images.find((image) => image.src === '/logo.png');
    expect(logo).toMatchObject({ alt: 'Acme Plumbing logo', naturalWidth: 120, naturalHeight: 40, renderedWidth: 120, loaded: true });
    expect(evidence.images.find((image) => image.src === '/hero.jpg')?.alt).toBe('');
    expect(evidence.images.find((image) => image.src === '/missing.jpg')?.alt).toBeNull();
  });

  it('captures navigation and resource timing with redacted network URLs', () => {
    const evidence = collect();
    expect(evidence.performance.navigation).toMatchObject({ ttfbMs: 120, loadEventMs: 800 });
    expect(evidence.performance.paint.firstContentfulPaintMs).toBe(150);
    expect(evidence.performance.resources).toHaveLength(2);
    const script = evidence.performance.resources.find((resource) => resource.type === 'script');
    expect(script?.thirdParty).toBe(true);
    expect(script?.url).not.toContain('secret');
    expect(script?.url).toContain('redacted');
    expect(evidence.performance.resources.find((resource) => resource.type === 'stylesheet')).toBeDefined();
  });

  it('records invalid JSON-LD as a parse error', () => {
    prepareFixture(INVALID_JSON_LD_FIXTURE);
    const evidence = collect();
    expect(evidence.structuredData.jsonLdParseErrors).toBe(1);
    // This fixture has a <main> with text, so no main-content limitation applies.
    expect(evidence.limitations.map((limitation) => limitation.code)).not.toContain('no-main-content');
    expect(evidence.mainContent.selector).toBe('html > body > main');
  });

  it('uses the body as a fallback when there is no main element, excluding script text', () => {
    prepareFixture(NO_MAIN_BODY_FIXTURE);
    const evidence = collect();
    expect(evidence.meta.language).toBe('fr');
    expect(evidence.mainContent.selector).toBe('html > body');
    expect(evidence.mainContent.text).toContain('Plain page text without a main element.');
    expect(evidence.mainContent.text).not.toContain('ignored');
    expect(evidence.limitations.map((limitation) => limitation.code)).not.toContain('no-main-content');
  });

  it('reports missing main content when the main region and body hold only non-content elements', () => {
    prepareFixture(EMPTY_CONTENT_FIXTURE);
    const evidence = collect();
    expect(evidence.mainContent.selector).toBeNull();
    expect(evidence.limitations.map((limitation) => limitation.code)).toContain('no-main-content');
  });
});
