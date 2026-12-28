import type {
  DnsLookup,
  HttpTransport,
  TransportRequest,
  TransportResponse,
} from '../src/index.js';

export interface MockResponse {
  statusCode: number;
  headers?: Record<string, string>;
  body?: string | Uint8Array;
  ttfbMs?: number;
  truncated?: boolean;
  delayMs?: number;
  error?: { code?: string; message?: string };
}

export type MockRoute = MockResponse | ((request: TransportRequest) => MockResponse | Promise<MockResponse>);

export interface MockTransport {
  transport: HttpTransport;
  requests: TransportRequest[];
}

export function createMockTransport(routes: Record<string, MockRoute>): MockTransport {
  const requests: TransportRequest[] = [];
  const transport: HttpTransport = {
    async request(request: TransportRequest): Promise<TransportResponse> {
      requests.push(request);
      const route = routes[request.url];
      if (route === undefined) {
        return {
          url: request.url,
          statusCode: 404,
          headers: { 'content-type': 'text/html' },
          body: new Uint8Array(Buffer.from('<html><body>not found</body></html>')),
          ttfbMs: 1,
        };
      }
      const mock = typeof route === 'function' ? await route(request) : route;
      if (mock.delayMs !== undefined && mock.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, mock.delayMs));
      }
      if (mock.error !== undefined) {
        throw Object.assign(new Error(mock.error.message ?? 'mock error'), { code: mock.error.code });
      }
      const body = mock.body === undefined
        ? new Uint8Array()
        : typeof mock.body === 'string'
          ? new Uint8Array(Buffer.from(mock.body))
          : mock.body;
      return {
        url: request.url,
        statusCode: mock.statusCode,
        headers: mock.headers ?? { 'content-type': 'text/html; charset=utf-8' },
        body,
        ttfbMs: mock.ttfbMs ?? 5,
        truncated: mock.truncated ?? false,
      };
    },
  };
  return { transport, requests };
}

export const publicLookup: DnsLookup = async () => ['93.184.216.34'];

export function lookupByHost(map: Record<string, readonly string[]>): DnsLookup {
  return async (hostname) => {
    const addresses = map[hostname.toLowerCase()];
    if (addresses === undefined) {
      throw new Error(`ENOTFOUND ${hostname}`);
    }
    return addresses;
  };
}

export function htmlPage(links: string[], body = 'content'): MockResponse {
  const anchors = links.map((href) => `<a href="${href}">${href}</a>`).join('');
  return {
    statusCode: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' },
    body: `<html><head><title>T</title></head><body>${anchors}<p>${body}</p></body></html>`,
  };
}

export function sitemapXml(urls: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((url) => `<url><loc>${url}</loc></url>`).join('')}</urlset>`;
}

export function sitemapIndexXml(sitemaps: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemaps.map((url) => `<sitemap><loc>${url}</loc></sitemap>`).join('')}</sitemapindex>`;
}
