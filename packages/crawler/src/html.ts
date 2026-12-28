export interface ExtractedLink {
  href: string;
  text: string | null;
  rel: string | null;
}

export interface ExtractedHtml {
  baseHref: string | null;
  links: readonly ExtractedLink[];
}

export function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

function extractAttributes(source: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  for (const match of source.matchAll(pattern)) {
    const name = (match[1] ?? '').toLowerCase();
    const value = match[3] ?? match[4] ?? match[5] ?? '';
    if (name !== '') {
      attributes[name] = decodeHtmlEntities(value);
    }
  }
  return attributes;
}

function textOf(fragment: string): string | null {
  const withoutTags = decodeHtmlEntities(fragment.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  if (withoutTags === '') {
    return null;
  }
  return withoutTags.slice(0, 200);
}

function isCrawlableHref(href: string): boolean {
  const lowered = href.trim().toLowerCase();
  return lowered !== ''
    && !lowered.startsWith('#')
    && !lowered.startsWith('javascript:')
    && !lowered.startsWith('mailto:')
    && !lowered.startsWith('tel:')
    && !lowered.startsWith('data:');
}

/** Extracts anchors and the base href without a full HTML parser. */
export function extractHtml(html: string): ExtractedHtml {
  const baseMatch = /<base\b([^>]*)>/i.exec(html);
  const baseAttributes = baseMatch !== null ? extractAttributes(baseMatch[1] ?? '') : {};
  const baseHref = baseAttributes['href'] ?? null;

  const links: ExtractedLink[] = [];
  const anchorPattern = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(anchorPattern)) {
    const attributes = extractAttributes(match[1] ?? '');
    const href = attributes['href'];
    if (href === undefined || !isCrawlableHref(href)) {
      continue;
    }
    links.push({
      href,
      text: textOf(match[2] ?? ''),
      rel: attributes['rel'] ?? null,
    });
  }
  return { baseHref, links };
}

export function charsetFromContentType(contentType: string | null | undefined): string | null {
  if (contentType === null || contentType === undefined) {
    return null;
  }
  const match = /charset\s*=\s*"?([A-Za-z0-9._:-]+)"?/i.exec(contentType);
  return match?.[1]?.trim() ?? null;
}

export function sniffMetaCharset(bytes: Uint8Array): string | null {
  const head = Buffer.from(bytes.subarray(0, 4096)).toString('latin1');
  const direct = /<meta[^>]+charset\s*=\s*["']?([A-Za-z0-9._:-]+)/i.exec(head);
  if (direct?.[1] !== undefined) {
    return direct[1];
  }
  const httpEquiv = /<meta[^>]+content\s*=\s*["'][^"']*charset\s*=\s*([A-Za-z0-9._:-]+)/i.exec(head);
  return httpEquiv?.[1] ?? null;
}

export function decodeBody(bytes: Uint8Array, charset: string | null): string {
  const label = charset ?? 'utf-8';
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

export function contentMimeType(contentType: string | null | undefined): string {
  if (contentType === null || contentType === undefined) {
    return '';
  }
  return (contentType.split(';')[0] ?? '').trim().toLowerCase();
}
