import type { CheerioAPI } from 'cheerio';
import type { RobotsEvidence } from '@yoginetwork/rules-technical-seo';
import type { MetadataEvidence, ValueWithSource } from './types.js';
import { normalizeWhitespace, splitList, uniqueStrings } from './text.js';

export interface MetadataExtraction {
  metadata: MetadataEvidence;
  title: string | null;
  metaDescription: string | null;
  canonical: string | null;
  canonicalCount: number;
  robots: RobotsEvidence;
}

export function extractMetadata($: CheerioAPI, headers: Readonly<Record<string, string>>): MetadataExtraction {
  const titles: ValueWithSource<string>[] = [];
  $('title').each((_, element) => {
    titles.push({ value: normalizeWhitespace($(element).text()), source: 'html', confidence: 'high' });
  });

  const metaDescriptions: ValueWithSource<string>[] = [];
  $('meta[name]').each((_, element) => {
    const $meta = $(element);
    if (($meta.attr('name') ?? '').trim().toLowerCase() !== 'description') {
      return;
    }
    metaDescriptions.push({
      value: ($meta.attr('content') ?? '').trim(),
      source: 'html',
      confidence: 'high',
    });
  });

  const canonicalUrls: ValueWithSource<string>[] = [];
  $('link[rel]').each((_, element) => {
    const $link = $(element);
    const rel = splitList($link.attr('rel'));
    if (!rel.includes('canonical')) {
      return;
    }
    canonicalUrls.push({
      value: ($link.attr('href') ?? '').trim(),
      source: 'html',
      confidence: 'high',
    });
  });

  const directives: ValueWithSource<string>[] = [];
  const metaDirectives: string[] = [];
  $('meta[name]').each((_, element) => {
    const $meta = $(element);
    const name = ($meta.attr('name') ?? '').trim().toLowerCase();
    if (name !== 'robots' && name !== 'googlebot' && name !== 'bingbot') {
      return;
    }
    for (const directive of splitList($meta.attr('content'))) {
      metaDirectives.push(directive);
      directives.push({ value: directive, source: 'html', confidence: 'high' });
    }
  });

  const headerDirectives: string[] = [];
  const headerValue = headers['x-robots-tag'] ?? headers['X-Robots-Tag'];
  for (const directive of splitList(headerValue)) {
    headerDirectives.push(directive);
    directives.push({ value: directive, source: 'http-headers', confidence: 'high' });
  }

  const allDirectives = uniqueStrings([...metaDirectives, ...headerDirectives]);
  const noindex = allDirectives.includes('noindex') || allDirectives.includes('none');
  const explicitIndex = allDirectives.includes('index') || allDirectives.includes('all');
  const metaNoindex = metaDirectives.includes('noindex') || metaDirectives.includes('none');
  const headerNoindex = headerDirectives.includes('noindex') || headerDirectives.includes('none');
  const bothSources = metaDirectives.length > 0 && headerDirectives.length > 0;

  const openGraph: Record<string, string> = {};
  $('meta[property]').each((_, element) => {
    const $meta = $(element);
    const property = ($meta.attr('property') ?? '').trim().toLowerCase();
    if (!property.startsWith('og:')) {
      return;
    }
    const content = $meta.attr('content');
    if (content !== undefined && !(property in openGraph)) {
      openGraph[property] = content;
    }
  });

  const title = titles.length > 0 ? titles[0]?.value ?? null : null;
  const firstDescription = metaDescriptions[0];
  return {
    metadata: {
      titles,
      metaDescriptions,
      canonicalUrls,
      robotsDirectives: directives,
      openGraph,
      baseHref: $('base[href]').first().attr('href')?.trim() ?? null,
      language: $('html[lang]').first().attr('lang')?.trim() ?? null,
    },
    title,
    metaDescription: firstDescription === undefined ? null : firstDescription.value,
    canonical: canonicalUrls.length > 0 ? canonicalUrls[0]?.value ?? null : null,
    canonicalCount: canonicalUrls.length,
    robots: {
      index: !noindex,
      noindex,
      directives: allDirectives,
      blockedByRobots: null,
      conflict: bothSources && metaNoindex !== headerNoindex && (metaNoindex || headerNoindex)
        ? true
        : explicitIndex && noindex,
    },
  };
}

