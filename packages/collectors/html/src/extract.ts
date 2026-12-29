import * as cheerio from 'cheerio';
import type { CrawlPage } from '@yoginetwork/crawler';
import type { RobotsEvidence } from '@yoginetwork/rules-technical-seo';
import type { LinkEvidence } from '@yoginetwork/rules-conversion';
import { formatAddressValue } from '@yoginetwork/rules-local-seo';
import type { HtmlPageDetails, HtmlPageEvidence, PageLimitation } from './types.js';
import { extractMetadata } from './metadata.js';
import { extractContent } from './content.js';
import { extractStructuredData } from './structured.js';
import { extractBusiness } from './business.js';
import { classifyPage, extractCtas, extractForms, extractPricing, extractTrustSignals } from './conversion.js';
import { extractAnalytics } from './analytics.js';
import { normalizeWhitespace, resolveUrl } from './text.js';

export const EXTRACTOR_NAME = '@yoginetwork/collector-html';

export interface PageExtractionOptions {
  capturedAt: string;
  extractorVersion: string;
  mainContentSelectors: readonly string[];
  minWordsForContentHash: number;
  /** Crawled pages keyed by compareKey(url), used for link/canonical checks (no fetching). */
  pagesByKey: ReadonlyMap<string, CrawlPage>;
  isOrphan?: boolean | null;
}

/** Upper bound on visible text kept per page for local-SEO wording checks. */
const MAX_VISIBLE_TEXT_CHARS = 20_000;

export function compareKey(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

function emptyDetails(): HtmlPageDetails {
  return {
    metadata: {
      titles: [],
      metaDescriptions: [],
      canonicalUrls: [],
      robotsDirectives: [],
      openGraph: {},
      baseHref: null,
      language: null,
    },
    mainContent: { selector: 'none', text: '', wordCount: 0, hash: null, confidence: 'low' },
    headings: [],
    links: [],
    images: [],
    resources: [],
    structuredData: { jsonLdBlocks: [], entities: [], syntaxErrors: [], formatsFound: [], confidence: 'low' },
    business: {
      name: null,
      address: null,
      phones: [],
      emails: [],
      openingHours: [],
      hoursRaw: [],
      mapsLinks: [],
      telLinks: [],
      whatsappLinks: [],
    },
    contact: { contactPageUrls: [], telephones: [], emails: [], whatsappLinks: [], mapsLinks: [], hasContactForm: false },
    ctas: [],
    forms: [],
    analytics: { tags: [], scripts: [], inlineSamples: [], confidence: 'low', note: 'No HTML was available.' },
    performance: {
      ttfbMs: null,
      responseSizeBytes: null,
      statusCode: null,
      contentType: null,
      contentEncoding: null,
      cacheControl: null,
      resourceCounts: {},
    },
    pageType: { conversion: 'other', schema: 'other', confidence: 'medium' },
    visible: {},
  };
}

function pageLimitations(page: CrawlPage): PageLimitation[] {
  const limitations: PageLimitation[] = [];
  if (page.html === undefined || page.html === null) {
    limitations.push({
      code: 'html-unavailable',
      message: `No HTML body was retained for ${page.url} (status ${page.status}).`,
    });
  }
  if (page.truncated === true) {
    limitations.push({
      code: 'response-truncated',
      message: 'The response was truncated at the crawler byte limit; later HTML was not inspected.',
    });
  }
  const contentType = (page.contentType ?? '').toLowerCase();
  if (contentType !== '' && !contentType.includes('html')) {
    limitations.push({
      code: 'not-html',
      message: `The response content type is "${page.contentType}", so HTML evidence is limited.`,
    });
  }
  limitations.push({
    code: 'static-html-only',
    message: 'Only static HTML was inspected; JavaScript-rendered content is not executed or observed.',
  });
  return limitations;
}

export function checkEvidence(
  url: string,
  pagesByKey: ReadonlyMap<string, CrawlPage>,
): { url: string; status: 'ok' | 'broken' | 'unchecked' | null; statusCode: number | null } | null {
  const target = pagesByKey.get(compareKey(url));
  if (target === undefined) {
    return null;
  }
  const statusCode = target.statusCode ?? null;
  if (target.status === 'ok' || target.status === 'redirected') {
    return { url: target.finalUrl, status: 'ok', statusCode };
  }
  if (statusCode !== null && statusCode >= 400) {
    return { url: target.finalUrl, status: 'broken', statusCode };
  }
  return { url: target.finalUrl, status: 'unchecked', statusCode };
}

function splitRobots(page: CrawlPage, robots: RobotsEvidence): RobotsEvidence {
  return {
    ...robots,
    blockedByRobots: page.error === 'robots-disallowed' ? true : page.status === 'skipped' ? null : false,
  };
}

export function extractPage(page: CrawlPage, options: PageExtractionOptions): HtmlPageEvidence {
  const limitations = pageLimitations(page);
  const provenance = {
    url: page.url,
    finalUrl: page.finalUrl,
    crawlStatus: page.status,
    discovery: page.discovery,
    depth: page.depth,
    capturedAt: options.capturedAt,
    extractor: `${EXTRACTOR_NAME}@${options.extractorVersion}`,
  };
  const details = emptyDetails();
  const html = page.html ?? null;

  if (html === null || html.trim() === '') {
    return {
      url: page.url,
      finalUrl: page.finalUrl,
      provenance,
      limitations,
      fieldConfidence: [
        { field: 'html', confidence: 'high', source: 'crawler', note: 'No HTML body retained by the crawler.' },
        { field: 'ttfbMs', confidence: 'high', source: 'http-headers' },
      ],
      details,
      technicalSeo: {
        url: page.url,
        finalUrl: page.finalUrl,
        statusCode: page.statusCode ?? null,
        redirect: page.redirectChain.length > 0
          ? {
            chain: [page.url, ...page.redirectChain.map((hop) => hop.location ?? hop.url)],
            hops: page.redirectChain.length,
            loop: page.error === 'redirect-loop',
            httpsToHttp: null,
          }
          : null,
        crawlDepth: page.depth,
        isOrphan: options.isOrphan ?? null,
      },
      localSeo: { url: page.url, isPrimary: false, locationId: null },
      conversion: { url: page.url, isPrimary: false, pageType: 'other' },
      schema: { url: page.url },
      tracking: { url: page.url },
      performance: {
        url: page.url,
        context: {
          source: 'http',
          device: null,
          viewport: null,
          conditions: 'HTTP response only; no browser execution',
          capturedAt: options.capturedAt,
        },
        server: page.ttfbMs === null || page.ttfbMs === undefined
          ? null
          : { url: page.finalUrl, ttfbMs: page.ttfbMs, statusCode: page.statusCode ?? null },
        redirect: page.redirectChain.length > 0
          ? {
            chain: page.redirectChain.map((hop) => ({ url: hop.url, statusCode: hop.statusCode, durationMs: null })),
            totalDurationMs: null,
          }
          : null,
      },
    };
  }

  const $ = cheerio.load(html);
  const metadata = extractMetadata($, page.headers ?? {});
  const baseUrl = resolveUrl(metadata.metadata.baseHref ?? '', page.finalUrl)?.toString() ?? page.finalUrl;
  const pageHostname = new URL(page.finalUrl).hostname.toLowerCase();
  const content = extractContent($, {
    pageHostname,
    baseUrl,
    selectors: options.mainContentSelectors,
    minWordsForHash: options.minWordsForContentHash,
  });
  const structured = extractStructuredData($);
  const business = extractBusiness($, {
    jsonLdBlocks: structured.jsonLdBlocks,
    entities: structured.entities,
    links: content.links,
    mainText: content.mainContent.text,
  });
  const pageLinkEvidence: LinkEvidence[] = content.links.map((link) => ({
    href: link.resolvedUrl ?? link.href,
    text: link.text,
    selector: link.selector,
    rel: link.rel,
  }));
  const forms = extractForms($, pageLinkEvidence);
  const ctas = extractCtas($);
  const hasContactForm = forms.some((entry) => entry.form.purpose === 'contact');
  const contactPageUrls = content.links
    .filter((link) => link.resolvedUrl !== null)
    .filter((link) => {
      try {
        return /\/(contact|kontakt|contacto|contatti|contato)(\/|$|\.)/i.test(new URL(link.resolvedUrl ?? '').pathname);
      } catch {
        return false;
      }
    })
    .map((link) => link.resolvedUrl ?? '');
  const analytics = extractAnalytics($, new URL(page.finalUrl).origin);
  const pageType = classifyPage(page.finalUrl, structured.entities);

  const h1 = content.headings.find((heading) => heading.level === 1)?.text ?? null;
  const breadcrumbLabels = $('nav[aria-label*="readcrumb"], .breadcrumb, [class*="breadcrumb"]')
    .find('a, [aria-current="page"]')
    .map((_, element) => normalizeWhitespace($(element).text()))
    .get()
    .filter((text) => text !== '');
  const ratingEntity = structured.entities.find((entity) =>
    (entity.types ?? []).some((type) => type.toLowerCase() === 'aggregaterating'),
  );
  const ratingValue = Number(ratingEntity?.properties?.['ratingValue']);
  const reviewCount = Number(ratingEntity?.properties?.['reviewCount']);
  const priceMatch = /(?:[$€£¥]\s?(\d[\d.,]*))|(?:(\d[\d.,]*)\s?(?:USD|EUR|GBP|CHF|AUD|CAD))/.exec(content.mainContent.text);
  const currencySymbol = /[$€£¥]/.exec(content.mainContent.text)?.[0] ?? null;
  const currency = currencySymbol === '€' ? 'EUR' : currencySymbol === '£' ? 'GBP' : currencySymbol === '¥' ? 'JPY' : currencySymbol === '$' ? 'USD' : null;
  const visible = {
    name: business.name?.value ?? null,
    headline: h1,
    price: priceMatch?.[1] ?? priceMatch?.[2] ?? null,
    currency,
    ratingValue: Number.isFinite(ratingValue) ? ratingValue : null,
    reviewCount: Number.isFinite(reviewCount) ? reviewCount : null,
    breadcrumbLabels: breadcrumbLabels.length > 0 ? breadcrumbLabels : null,
  };

  const trustSignals = extractTrustSignals($, content.mainContent.text, structured.entities);
  const pricing = extractPricing(content.mainContent.text, structured.entities);
  const canonicalTargetUrl = resolveUrl(metadata.canonical ?? '', baseUrl);
  const canonicalTarget = canonicalTargetUrl === undefined
    ? null
    : (() => {
      const target = options.pagesByKey.get(compareKey(canonicalTargetUrl.toString()));
      return {
        url: canonicalTargetUrl.toString(),
        statusCode: target?.statusCode ?? null,
        noindex: null,
      };
    })();

  const technicalLinks = content.links
    .filter((link) => link.resolvedUrl !== null && /^https?:/i.test(link.resolvedUrl))
    .map((link) => {
      const url = link.resolvedUrl ?? link.href;
      const check = checkEvidence(url, options.pagesByKey);
      return {
        href: url,
        text: link.text === '' ? null : link.text,
        accessibleName: link.accessibleName,
        rel: link.rel,
        internal: link.internal,
        check,
        redirectedTo: check !== null && compareKey(check.url) !== compareKey(url) ? check.url : null,
      };
    });

  const technicalImages = content.images.map((image) => {
    const role = (image.role ?? '').toLowerCase();
    return {
      src: image.src,
      alt: image.alt,
      decorative: role === 'presentation' || role === 'none' ? true : null,
      role: image.role,
      check: image.resolvedUrl === null ? null : checkEvidence(image.resolvedUrl, options.pagesByKey),
    };
  });

  const soft404Signals: string[] = [];
  if (page.statusCode === 200) {
    const titleText = (metadata.title ?? '').toLowerCase();
    const h1Text = (h1 ?? '').toLowerCase();
    if (/\b404\b|not found|page missing/.test(titleText)) {
      soft404Signals.push('title mentions not-found content');
    }
    if (/\b404\b|not found|page missing/.test(h1Text)) {
      soft404Signals.push('main heading mentions not-found content');
    }
    if (soft404Signals.length > 0 && content.mainContent.wordCount > 300) {
      soft404Signals.length = 0;
    }
  }

  const openingHours = business.openingHours.length > 0
    ? business.openingHours
    : business.hoursRaw.length > 0
      ? undefined
      : [];
  if (business.hoursRaw.length > 0 && business.openingHours.length === 0) {
    limitations.push({
      code: 'hours-unparsed',
      message: `Opening hours text was found but could not be parsed into periods: ${business.hoursRaw.join('; ')}`,
    });
  }

  details.metadata = metadata.metadata;
  details.mainContent = content.mainContent;
  details.headings = content.headings;
  details.links = content.links;
  details.images = content.images;
  details.resources = content.resources;
  details.structuredData = {
    jsonLdBlocks: structured.jsonLdBlocks,
    entities: structured.entities,
    syntaxErrors: structured.syntaxErrors,
    formatsFound: structured.formatsFound,
    confidence: 'high',
  };
  details.business = business;
  details.contact = {
    contactPageUrls,
    telephones: business.phones.map((phone) => phone.value),
    emails: business.emails.map((email) => email.value),
    whatsappLinks: business.whatsappLinks,
    mapsLinks: business.mapsLinks,
    hasContactForm,
  };
  details.ctas = ctas;
  details.forms = forms;
  details.analytics = {
    tags: analytics.tags,
    scripts: analytics.scripts,
    inlineSamples: analytics.inlineSamples,
    confidence: analytics.tags.length > 0 ? 'high' : 'medium',
    note: 'Static HTML detection only: tags are reported as installed, never as loaded or firing.',
  };
  details.performance = {
    ttfbMs: page.ttfbMs ?? null,
    responseSizeBytes: page.responseSizeBytes ?? null,
    statusCode: page.statusCode ?? null,
    contentType: page.contentType ?? null,
    contentEncoding: page.headers?.['content-encoding'] ?? null,
    cacheControl: page.headers?.['cache-control'] ?? null,
    resourceCounts: content.resourceCounts,
  };
  details.pageType = { conversion: pageType.conversion, schema: pageType.schema, confidence: pageType.confidence };
  details.visible = visible;

  const redirectEvidence = page.redirectChain.length > 0
    ? {
      chain: [page.url, ...page.redirectChain.map((hop) => hop.location ?? hop.url)],
      hops: page.redirectChain.length,
      loop: page.error === 'redirect-loop',
      httpsToHttp: page.url.startsWith('https://') && page.finalUrl.startsWith('http://'),
    }
    : null;

  const performanceResources = content.resources.map((resource) => ({
    url: resource.url,
    type: (resource.type === 'style' ? 'stylesheet' : resource.type) as
      | 'script' | 'stylesheet' | 'image' | 'font' | 'document' | 'media' | 'other',
    thirdParty: resource.thirdParty,
    statusCode: null,
    transferSizeBytes: null,
    decodedSizeBytes: null,
    contentType: null,
    contentEncoding: null,
    cacheControl: null,
    // Static HTML lists sub-resources but never fetches them, so their headers are unknown.
    headersRead: false,
    durationMs: null,
  }));

  const isPrimary = pageType.schema === 'home';
  return {
    url: page.url,
    finalUrl: page.finalUrl,
    provenance,
    limitations,
    fieldConfidence: [
      { field: 'title', confidence: 'high', source: 'html' },
      { field: 'metaDescription', confidence: 'high', source: 'html' },
      { field: 'canonical', confidence: 'high', source: 'html' },
      { field: 'robotsDirectives', confidence: 'high', source: 'html' },
      { field: 'headings', confidence: 'high', source: 'html' },
      { field: 'mainContent.wordCount', confidence: content.mainContent.confidence, source: 'html' },
      { field: 'mainContent.hash', confidence: content.mainContent.hash === null ? 'low' : 'high', source: 'heuristic', note: 'Non-cryptographic fingerprint of normalized text.' },
      { field: 'structuredData', confidence: details.structuredData.confidence, source: 'json-ld' },
      { field: 'businessName', confidence: business.name?.confidence ?? 'medium', source: business.name?.source ?? 'heuristic' },
      { field: 'address', confidence: business.address?.confidence ?? 'medium', source: business.address?.source ?? 'heuristic' },
      { field: 'phones', confidence: business.phones.some((phone) => phone.source === 'html') ? 'high' : 'medium', source: 'html' },
      { field: 'analytics', confidence: details.analytics.confidence, source: 'html', note: 'Installation only; firing requires a browser.' },
      { field: 'ctas', confidence: 'medium', source: 'heuristic', note: 'Primary CTA is a class/text heuristic; visibility is not measured.' },
      { field: 'ttfbMs', confidence: 'high', source: 'http-headers' },
      { field: 'resources', confidence: 'high', source: 'html', note: 'Static HTML resources only; no network waterfall.' },
    ],
    details,
    technicalSeo: {
      url: page.url,
      finalUrl: page.finalUrl,
      statusCode: page.statusCode ?? null,
      redirect: redirectEvidence,
      title: metadata.title,
      metaDescription: metadata.metaDescription,
      headings: content.headings,
      wordCount: content.mainContent.wordCount,
      mainContentHash: content.mainContent.hash,
      robots: splitRobots(page, metadata.robots),
      intentionalNoindex: undefined,
      canonical: metadata.canonical,
      canonicalCount: metadata.canonicalCount,
      canonicalTarget,
      links: technicalLinks,
      resources: content.resources.map((resource) => ({ url: resource.url, type: resource.type })),
      images: technicalImages,
      soft404: soft404Signals.length > 0 ? { isSoft404: true, signals: soft404Signals } : { isSoft404: false },
      isOrphan: options.isOrphan ?? null,
      crawlDepth: page.depth,
    },
    localSeo: {
      url: page.url,
      isPrimary,
      locationId: null,
      businessName: business.name?.value ?? null,
      address: business.address?.value ?? null,
      phones: business.phones.map((phone) => phone.value),
      links: content.links.map((link) => ({
        href: link.resolvedUrl ?? link.href,
        text: link.text === '' ? undefined : link.text,
      })),
      jsonLd: structured.jsonLdBlocks,
      openingHours,
      hasContactForm,
      title: metadata.title,
      h1s: content.headings.filter((heading) => heading.level === 1).map((heading) => heading.text),
      visibleText: content.mainContent.text.slice(0, MAX_VISIBLE_TEXT_CHARS),
    },
    conversion: {
      url: page.url,
      isPrimary,
      pageType: pageType.conversion,
      ctas: ctas.map((cta) => ({ selector: cta.selector, text: cta.text, href: cta.href, primary: cta.primary })),
      links: pageLinkEvidence,
      contact: {
        phones: business.phones.map((phone) => phone.value),
        emails: business.emails.map((email) => email.value),
        address: business.address === null ? null : formatAddressValue(business.address.value),
        contactLinks: content.links
          .filter((link) => link.resolvedUrl !== null && contactPageUrls.includes(link.resolvedUrl))
          .map((link) => ({ href: link.resolvedUrl, text: link.text })),
      },
      forms: forms.map((entry) => entry.form),
      trustSignals,
      pricing,
    },
    schema: {
      url: page.url,
      entities: structured.entities,
      syntaxErrors: structured.syntaxErrors,
      pageType: pageType.schema,
      hasBreadcrumbNavigation: breadcrumbLabels.length > 0,
      visible,
    },
    tracking: {
      url: page.url,
      tags: analytics.tags,
      // Static HTML sees no outgoing payloads; inline script source is kept apart so a number in
      // page config (e.g. a WhatsApp button) is never mistaken for data sent to tracking.
      payloadSamples: null,
      scriptSamples: analytics.inlineScripts,
      consent: undefined,
      pageviewCount: undefined,
    },
    performance: {
      url: page.url,
      context: {
        source: 'http',
        device: null,
        viewport: null,
        conditions: 'single HTTP response captured by the crawler; no browser rendering or throttling',
        capturedAt: options.capturedAt,
      },
      server: page.ttfbMs === null || page.ttfbMs === undefined
        ? null
        : { url: page.finalUrl, ttfbMs: page.ttfbMs, statusCode: page.statusCode ?? null },
      redirect: page.redirectChain.length > 0
        ? {
          chain: page.redirectChain.map((hop) => ({ url: hop.url, statusCode: hop.statusCode, durationMs: null })),
          totalDurationMs: null,
        }
        : null,
      resources: performanceResources,
    },
  };
}
