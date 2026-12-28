import type { CrawlLink, CrawlPage } from './types.js';
import type { FetchContext } from './fetch-utils.js';
import { normalizeUrl, resolveLocation, urlKey } from './url.js';
import { extractHtml } from './html.js';

/** Extracts internal/external links from HTML using the configured URL policy. */
export function extractLinks(
  context: FetchContext,
  html: string,
  baseUrl: string,
): CrawlPage['links'] {
  const document = extractHtml(html);
  const base = document.baseHref !== null
    ? resolveLocation(baseUrl, document.baseHref) ?? baseUrl
    : baseUrl;
  const internal = new Map<string, CrawlLink>();
  const external = new Map<string, CrawlLink>();
  for (const link of document.links) {
    const normalized = normalizeUrl(link.href, base, context.config);
    if (normalized === undefined) {
      continue;
    }
    const entry: CrawlLink = {
      url: normalized,
      href: link.href,
      text: link.text,
      rel: link.rel,
    };
    const key = urlKey(normalized);
    const target = context.isInternal(normalized) ? internal : external;
    if (!target.has(key)) {
      target.set(key, entry);
    }
  }
  return {
    internal: [...internal.values()].slice(0, 2_000),
    external: [...external.values()].slice(0, 2_000),
  };
}
