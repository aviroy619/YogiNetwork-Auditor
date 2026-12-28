import type {
  CrawlConfig,
  DnsLookup,
  DiscoverySource,
  HttpTransport,
  TransportResponse,
} from './types.js';
import { HostRateLimiter, parseRetryAfter } from './rate-limit.js';
import { sleep } from './url.js';

export interface FetchContext {
  transport: HttpTransport;
  lookup: DnsLookup;
  config: CrawlConfig;
  limiter: HostRateLimiter;
  isInternal: (url: string) => boolean;
}

export interface PageTask {
  url: string;
  depth: number;
  referrer: string | null;
  discovery: DiscoverySource;
}

const REQUEST_HEADERS = {
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-encoding': 'identity',
};

export function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message || error.name;
  }
  return String(error);
}

/** Transport request with Retry-After aware retries, serialized per host. */
export async function fetchWithRetries(
  context: FetchContext,
  url: string,
): Promise<TransportResponse> {
  const host = new URL(url).hostname.toLowerCase();
  return context.limiter.run(host, async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= context.config.maxRetries; attempt += 1) {
      if (context.config.signal?.aborted) {
        throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      }
      try {
        const response = await context.transport.request({
          url,
          method: 'GET',
          headers: { ...REQUEST_HEADERS, 'user-agent': context.config.userAgent },
          timeoutMs: context.config.timeoutMs,
          maxBytes: context.config.maxResponseBytes,
          signal: context.config.signal,
        });
        if (response.statusCode === 429 || response.statusCode === 503) {
          const wait = parseRetryAfter(
            response.headers['retry-after'],
            context.config.maxRetryDelayMs,
          ) ?? Math.min(1_000 * (attempt + 1), context.config.maxRetryDelayMs);
          context.limiter.setPenalty(host, wait);
          if (attempt < context.config.maxRetries) {
            await sleep(wait, context.config.signal);
            continue;
          }
        }
        return response;
      } catch (error) {
        lastError = error;
        const code = (error as { code?: string }).code;
        if (code === 'ETIMEDOUT' || (error as Error).message === 'timeout') {
          throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' });
        }
        if ((error as Error).name === 'AbortError' || context.config.signal?.aborted) {
          throw error;
        }
        if (attempt < context.config.maxRetries) {
          await sleep(
            Math.min(250 * (attempt + 1), context.config.maxRetryDelayMs),
            context.config.signal,
          );
          continue;
        }
        throw error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error(describeError(lastError));
  }, context.config.signal);
}
