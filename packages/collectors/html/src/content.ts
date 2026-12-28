import type { CheerioAPI } from 'cheerio';
import type {
  ExtractedImageEvidence,
  ExtractedLinkEvidence,
  ExtractedResourceEvidence,
  HeadingEvidenceItem,
  LinkKind,
  MainContentEvidence,
} from './types.js';
import {
  countWords,
  describeSelector,
  fingerprint,
  isMapsHref,
  isWhatsappHref,
  normalizeWhitespace,
  resolveUrl,
  splitList,
} from './text.js';

const DEFAULT_CONTENT_SELECTORS = ['main', '[role="main"]', 'article', '#content', '.content'] as const;

export interface ContentExtraction {
  mainContent: MainContentEvidence;
  headings: HeadingEvidenceItem[];
  links: ExtractedLinkEvidence[];
  images: ExtractedImageEvidence[];
  resources: ExtractedResourceEvidence[];
  resourceCounts: Record<string, number>;
}

function linkKind(href: string, internal: boolean): LinkKind {
  const lower = href.trim().toLowerCase();
  if (lower.startsWith('#')) {
    return 'anchor';
  }
  if (lower.startsWith('tel:')) {
    return 'telephone';
  }
  if (lower.startsWith('mailto:')) {
    return 'email';
  }
  if (isWhatsappHref(href)) {
    return 'whatsapp';
  }
  if (isMapsHref(href)) {
    return 'maps';
  }
  const parsed = resolveUrl(href, 'https://relative.invalid');
  if (parsed === undefined || (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')) {
    return 'other';
  }
  return internal ? 'internal' : 'external';
}

function extractLinks($: CheerioAPI, baseUrl: string, pageHostname: string): ExtractedLinkEvidence[] {
  const links: ExtractedLinkEvidence[] = [];
  $('a[href]').each((_, element) => {
    const $anchor = $(element);
    const href = ($anchor.attr('href') ?? '').trim();
    if (href === '') {
      return;
    }
    const resolved = resolveUrl(href, baseUrl);
    const internal = resolved !== undefined && resolved.hostname.toLowerCase() === pageHostname;
    const text = normalizeWhitespace($anchor.text());
    const imageAlt = normalizeWhitespace($anchor.find('img[alt]').first().attr('alt') ?? '');
    const ariaLabel = normalizeWhitespace($anchor.attr('aria-label') ?? '');
    const title = normalizeWhitespace($anchor.attr('title') ?? '');
    const accessibleName = ariaLabel !== '' ? ariaLabel : imageAlt !== '' ? imageAlt : title !== '' ? title : null;
    links.push({
      href,
      resolvedUrl: resolved === undefined ? null : resolved.toString(),
      text,
      accessibleName,
      rel: $anchor.attr('rel')?.trim() ?? null,
      target: $anchor.attr('target')?.trim() ?? null,
      internal,
      kind: linkKind(href, internal),
      selector: describeSelector('a', $anchor.attr('id') ?? null, $anchor.attr('class') ?? null),
    });
  });
  return links;
}

function extractImages($: CheerioAPI, baseUrl: string): ExtractedImageEvidence[] {
  const images: ExtractedImageEvidence[] = [];
  $('img').each((_, element) => {
    const $image = $(element);
    const src = ($image.attr('src') ?? '').trim();
    if (src === '') {
      return;
    }
    const alt = $image.attr('alt');
    images.push({
      src,
      resolvedUrl: resolveUrl(src, baseUrl)?.toString() ?? null,
      alt: alt === undefined ? null : alt.trim(),
      role: $image.attr('role')?.trim() ?? null,
      width: $image.attr('width')?.trim() ?? null,
      height: $image.attr('height')?.trim() ?? null,
      loading: $image.attr('loading')?.trim() ?? null,
      selector: describeSelector('img', $image.attr('id') ?? null, $image.attr('class') ?? null),
    });
  });
  return images;
}

function extractResources($: CheerioAPI, baseUrl: string, pageHostname: string): ExtractedResourceEvidence[] {
  const resources: ExtractedResourceEvidence[] = [];
  const seen = new Set<string>();
  const add = (rawUrl: string | undefined, type: ExtractedResourceEvidence['type']): void => {
    if (rawUrl === undefined || rawUrl.trim() === '') {
      return;
    }
    const resolved = resolveUrl(rawUrl, baseUrl);
    if (resolved === undefined) {
      return;
    }
    const key = `${type}:${resolved.toString()}`;
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    resources.push({
      url: resolved.toString(),
      type,
      thirdParty: resolved.hostname.toLowerCase() !== pageHostname,
      source: 'html',
    });
  };

  $('script[src]').each((_, element) => add($(element).attr('src'), 'script'));
  $('link[rel]').each((_, element) => {
    const $link = $(element);
    const rel = splitList($link.attr('rel'));
    const href = $link.attr('href');
    if (rel.includes('stylesheet')) {
      add(href, 'style');
      return;
    }
    if (rel.includes('icon') || rel.includes('apple-touch-icon')) {
      add(href, 'image');
      return;
    }
    if (rel.includes('preload')) {
      const as = ($link.attr('as') ?? '').trim().toLowerCase();
      add(href, as === 'font' ? 'font' : as === 'style' ? 'style' : as === 'image' ? 'image' : 'other');
    }
  });
  $('img[src]').each((_, element) => add($(element).attr('src'), 'image'));
  $('video[src], audio[src], source[src]').each((_, element) => add($(element).attr('src'), 'media'));
  $('iframe[src]').each((_, element) => add($(element).attr('src'), 'other'));

  return resources;
}

function countByType(resources: readonly ExtractedResourceEvidence[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const resource of resources) {
    counts[resource.type] = (counts[resource.type] ?? 0) + 1;
  }
  return counts;
}

export function extractContent(
  $: CheerioAPI,
  options: {
    pageHostname: string;
    baseUrl: string;
    selectors: readonly string[];
    minWordsForHash: number;
  },
): ContentExtraction {
  const headings: HeadingEvidenceItem[] = [];
  $('h1, h2, h3, h4, h5, h6').each((_, element) => {
    const $heading = $(element);
    const level = Number.parseInt(element.tagName.slice(1), 10);
    const text = normalizeWhitespace($heading.text());
    if (Number.isInteger(level) && text !== '') {
      headings.push({ level, text });
    }
  });

  const selectors = options.selectors.length > 0 ? options.selectors : DEFAULT_CONTENT_SELECTORS;
  let selector = 'body';
  let explicit = false;
  let text = '';
  for (const candidate of selectors) {
    const $candidate = $(candidate).first();
    if ($candidate.length === 0) {
      continue;
    }
    const $clone = $candidate.clone();
    $clone.find('script, style, noscript, template, svg').remove();
    const candidateText = normalizeWhitespace($clone.text());
    if (countWords(candidateText) >= 20 || candidateText.length >= 80) {
      selector = candidate;
      explicit = true;
      text = candidateText;
      break;
    }
  }
  if (!explicit) {
    const $clone = $('body').first().clone();
    $clone.find('script, style, noscript, template, svg, nav, header, footer, aside').remove();
    text = normalizeWhitespace($clone.text());
  }

  const wordCount = countWords(text);
  const links = extractLinks($, options.baseUrl, options.pageHostname);
  const images = extractImages($, options.baseUrl);
  const resources = extractResources($, options.baseUrl, options.pageHostname);

  return {
    mainContent: {
      selector,
      text,
      wordCount,
      hash: wordCount >= options.minWordsForHash ? fingerprint(text) : null,
      confidence: explicit ? 'high' : 'medium',
    },
    headings,
    links,
    images,
    resources,
    resourceCounts: countByType(resources),
  };
}
