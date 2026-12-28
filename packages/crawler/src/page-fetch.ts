import type {
  CrawlPage,
  CrawlPageStatus,
  RedirectHop,
  TransportResponse,
} from './types.js';
import { checkDestination } from './safety.js';
import { resolveLocation, sameHostname, urlKey } from './url.js';
import {
  charsetFromContentType,
  contentMimeType,
  decodeBody,
  sniffMetaCharset,
} from './html.js';
import { describeError, fetchWithRetries, type FetchContext, type PageTask } from './fetch-utils.js';
import { extractLinks } from './link-extract.js';

function basePage(task: PageTask): Omit<CrawlPage, 'status'> {
  return {
    url: task.url,
    requestedUrl: task.url,
    finalUrl: task.url,
    redirectChain: [],
    depth: task.depth,
    referrer: task.referrer,
    discovery: task.discovery,
    links: { internal: [], external: [] },
  };
}

function failurePage(
  task: PageTask,
  status: CrawlPageStatus,
  error: string,
  finalUrl: string,
  chain: readonly RedirectHop[],
): CrawlPage {
  return {
    ...basePage(task),
    finalUrl,
    status,
    error,
    redirectChain: [...chain],
  };
}

/** Fetches one page, following redirects manually with per-hop safety checks. */
export async function fetchPage(context: FetchContext, task: PageTask): Promise<CrawlPage> {
  let current = task.url;
  const chain: RedirectHop[] = [];
  const seen = new Set<string>([urlKey(current)]);
  const { config } = context;

  for (let hop = 0; hop <= config.maxRedirects; hop += 1) {
    if (config.signal?.aborted) {
      return failurePage(task, 'skipped', 'cancelled', current, chain);
    }
    if (!config.allowPrivateAddresses) {
      const check = await checkDestination(current, context.lookup);
      if (check.blocked) {
        return failurePage(
          task,
          'blocked',
          `destination-blocked:${check.reason ?? 'private-address'}`,
          current,
          chain,
        );
      }
    }

    let response: TransportResponse;
    try {
      response = await fetchWithRetries(context, current);
    } catch (error) {
      if (config.signal?.aborted) {
        return failurePage(task, 'skipped', 'cancelled', current, chain);
      }
      if ((error as { code?: string }).code === 'ETIMEDOUT') {
        return failurePage(task, 'timeout', 'timeout', current, chain);
      }
      return failurePage(task, 'error', `request-failed:${describeError(error)}`, current, chain);
    }

    const statusCode = response.statusCode;
    const location = response.headers['location'];
    if (statusCode >= 300 && statusCode < 400 && location !== undefined) {
      const next = resolveLocation(current, location);
      if (next === undefined) {
        return failurePage(task, 'error', 'invalid-redirect', current, chain);
      }
      chain.push({ url: current, statusCode, location: next });
      if (chain.length > config.maxRedirects) {
        return failurePage(task, 'error', 'too-many-redirects', current, chain);
      }
      if (seen.has(urlKey(next))) {
        return failurePage(task, 'error', 'redirect-loop', current, chain);
      }
      if (!context.isInternal(next)) {
        return failurePage(task, 'error', 'redirect-out-of-scope', current, chain);
      }
      seen.add(urlKey(next));
      current = next;
      continue;
    }

    const contentType = response.headers['content-type'] ?? null;
    const mime = contentMimeType(contentType);
    const looksLikeHtml = mime === ''
      && /<html|<head|<body/i.test(Buffer.from(response.body.subarray(0, 512)).toString('latin1'));
    const isHtml = mime === 'text/html' || mime === 'application/xhtml+xml' || looksLikeHtml;
    const charset = charsetFromContentType(contentType)
      ?? sniffMetaCharset(response.body)
      ?? (isHtml ? 'utf-8' : null);
    let html: string | null = null;
    let links: CrawlPage['links'] = { internal: [], external: [] };
    if (isHtml) {
      html = decodeBody(response.body, charset);
      links = extractLinks(context, html, current);
    }

    const failed = statusCode >= 400;
    const status: CrawlPageStatus = failed ? 'error' : chain.length > 0 ? 'redirected' : 'ok';

    return {
      ...basePage(task),
      finalUrl: current,
      status,
      statusCode,
      error: failed ? (statusCode === 429 ? 'rate-limited' : `http-${statusCode}`) : null,
      contentType,
      charset,
      ttfbMs: response.ttfbMs,
      responseSizeBytes: response.body.byteLength,
      truncated: response.truncated ?? false,
      redirectChain: [...chain],
      headers: response.headers,
      html,
      links,
    };
  }

  return failurePage(task, 'error', 'too-many-redirects', current, chain);
}

export function isInternalTo(
  startUrl: string,
  allowedHosts: readonly string[],
  candidate: string,
): boolean {
  const hostname = new URL(candidate).hostname.toLowerCase();
  return sameHostname(candidate, startUrl)
    || allowedHosts.some((host) => host.trim().toLowerCase() === hostname);
}
