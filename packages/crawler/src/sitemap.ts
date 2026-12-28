import { gunzipSync } from 'node:zlib';

export interface ParsedSitemap {
  type: 'urlset' | 'sitemapindex';
  urls: readonly string[];
  sitemaps: readonly string[];
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractLocs(xml: string): string[] {
  const matches = xml.matchAll(/<loc[^>]*>([\s\S]*?)<\/loc>/gi);
  const values: string[] = [];
  for (const match of matches) {
    const value = decodeXmlEntities(match[1] ?? '');
    if (/^https?:\/\//i.test(value)) {
      values.push(value);
    }
  }
  return values;
}

/** Parses an XML sitemap or sitemap index (optionally gzip-compressed). */
export function parseSitemap(body: Uint8Array): ParsedSitemap {
  let text: string;
  if (body.length > 2 && body[0] === 0x1f && body[1] === 0x8b) {
    text = gunzipSync(body).toString('utf8');
  } else {
    text = Buffer.from(body).toString('utf8');
  }
  if (/<sitemapindex[\s>]/i.test(text)) {
    return { type: 'sitemapindex', urls: [], sitemaps: extractLocs(text) };
  }
  return { type: 'urlset', urls: extractLocs(text), sitemaps: [] };
}
