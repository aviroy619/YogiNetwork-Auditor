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

describe('static metadata and content extraction', () => {
  it('extracts titles, descriptions, canonicals and robots directives', () => {
    const home = page('https://acme.test/');
    expect(home.technicalSeo.title).toBe('Acme Plumbing | Trusted Local Plumber');
    expect(home.technicalSeo.metaDescription).toContain('Emergency plumbing repairs');
    expect(home.technicalSeo.canonical).toBe('https://acme.test/');
    expect(home.technicalSeo.canonicalCount).toBe(1);
    expect(home.technicalSeo.robots?.index).toBe(true);
    expect(home.technicalSeo.robots?.directives).toEqual(expect.arrayContaining(['index', 'follow']));
    expect(home.details.metadata.language).toBe('en');
    expect(home.details.metadata.openGraph['og:site_name']).toBe('Acme Plumbing');
  });

  it('detects conflicting meta and header robots directives', () => {
    const conflict = page('https://acme.test/conflict');
    expect(conflict.technicalSeo.robots?.noindex).toBe(true);
    expect(conflict.technicalSeo.robots?.conflict).toBe(true);
    expect(conflict.details.metadata.robotsDirectives.map((entry) => entry.source)).toEqual(
      expect.arrayContaining(['html', 'http-headers']),
    );
  });

  it('extracts headings, word counts and exact-content fingerprints', () => {
    const home = page('https://acme.test/');
    expect(home.details.headings[0]).toEqual({ level: 1, text: 'Emergency plumbing in Springfield' });
    expect(home.technicalSeo.wordCount).toBeGreaterThan(30);
    expect(home.technicalSeo.mainContentHash).toMatch(/^[0-9a-f]{16}$/);
    expect(home.details.mainContent.selector).toBe('main');
    expect(home.details.mainContent.confidence).toBe('high');
  });

  it('keeps exact duplicate content signatures identical across pages', () => {
    const services = page('https://acme.test/services');
    const copy = page('https://acme.test/copy');
    expect(services.technicalSeo.mainContentHash).not.toBeNull();
    expect(services.technicalSeo.mainContentHash).toBe(copy.technicalSeo.mainContentHash);
    expect(copy.technicalSeo.mainContentHash).not.toBe(home().technicalSeo.mainContentHash);
  });

  it('records provenance and per-field extraction confidence', () => {
    const homePage = home();
    expect(homePage.provenance).toMatchObject({
      url: 'https://acme.test/',
      crawlStatus: 'ok',
      discovery: 'start',
      depth: 0,
      extractor: '@yoginetwork/collector-html@0.1.0',
    });
    expect(homePage.fieldConfidence.find((entry) => entry.field === 'title')).toMatchObject({
      confidence: 'high',
      source: 'html',
    });
    expect(homePage.fieldConfidence.find((entry) => entry.field === 'ctas')?.confidence).toBe('medium');
    expect(dataset.extractor).toBe('@yoginetwork/collector-html@0.1.0');
    expect(dataset.collectedAt).toBe('2026-01-01T00:00:05.000Z');
    expect(homePage.limitations.map((entry) => entry.code)).toContain('static-html-only');
  });

  it('records missing HTML and truncated responses as limitations', () => {
    const truncated = page('https://acme.test/truncated');
    expect(truncated.limitations.map((entry) => entry.code)).toContain('response-truncated');

    const api = page('https://acme.test/api');
    expect(api.limitations.map((entry) => entry.code)).toEqual(
      expect.arrayContaining(['html-unavailable', 'not-html']),
    );
    expect(api.technicalSeo.title).toBeUndefined();
    expect(api.localSeo.jsonLd).toBeUndefined();
    expect(api.performance.server?.ttfbMs).toBe(250);
    expect(api.performance.metrics).toBeUndefined();
  });
});

function home() {
  return page('https://acme.test/');
}

describe('links, images and resources', () => {
  it('classifies internal, external, telephone, email, WhatsApp and maps links', () => {
    const homePage = home();
    const kinds = homePage.details.links.map((link) => link.kind);
    expect(kinds).toEqual(expect.arrayContaining(['internal', 'telephone', 'email', 'whatsapp', 'maps']));
    const iframe = homePage.details.resources.find((resource) => resource.url.includes('youtube.com/embed'));
    expect(iframe?.thirdParty).toBe(true);
    const external = homePage.details.links.find((link) => link.href === 'https://wa.me/15550100100');
    expect(external?.kind).toBe('whatsapp');
    const internal = homePage.details.links.find((link) => link.href === '/contact');
    expect(internal?.resolvedUrl).toBe('https://acme.test/contact');
    expect(internal?.internal).toBe(true);
    const labelled = homePage.details.links.find((link) => link.href === '/');
    expect(labelled?.accessibleName).toBe('Acme Plumbing home');
    expect(homePage.localSeo.links?.length).toBe(homePage.details.links.length);
  });

  it('preserves missing vs empty alt text and decorative roles', () => {
    const images = home().details.images;
    expect(images.find((image) => image.src === '/logo.png')?.alt).toBe('Acme Plumbing logo');
    expect(images.find((image) => image.src === '/hero.jpg')?.alt).toBe('');
    expect(images.find((image) => image.src === '/missing-alt.jpg')?.alt).toBeNull();
    const decorative = home().technicalSeo.images?.find((image) => image.src === '/divider.png');
    expect(decorative?.decorative).toBe(true);
    const missingAlt = home().technicalSeo.images?.find((image) => image.src === '/missing-alt.jpg');
    expect(missingAlt?.alt).toBeNull();
  });

  it('records static resource URLs without inventing network measurements', () => {
    const homePage = home();
    const script = homePage.performance.resources?.find((resource) => resource.url.endsWith('/app.js'));
    expect(script).toMatchObject({ type: 'script', thirdParty: false, transferSizeBytes: null, durationMs: null });
    const stylesheet = homePage.performance.resources?.find((resource) => resource.url.endsWith('/styles.css'));
    expect(stylesheet?.type).toBe('stylesheet');
    const font = homePage.performance.resources?.find((resource) => resource.url.endsWith('/font.woff2'));
    expect(font?.type).toBe('font');
    expect(homePage.details.performance.resourceCounts['script']).toBeGreaterThanOrEqual(2);
  });
});
