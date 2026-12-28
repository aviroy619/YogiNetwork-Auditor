import http from 'node:http';
import https from 'node:https';
import { lookup } from 'node:dns/promises';
import type { DnsLookup, HttpTransport, TransportRequest, TransportResponse } from './types.js';

/** Default DNS resolver (all A/AAAA records). */
export const nodeDnsLookup: DnsLookup = async (hostname) => {
  const results = await lookup(hostname, { all: true });
  return results.map((result) => result.address);
};

function normalizeHeaders(raw: http.IncomingHttpHeaders): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(raw)) {
    if (value === undefined) {
      continue;
    }
    headers[name.toLowerCase()] = Array.isArray(value) ? value.join(', ') : value;
  }
  return headers;
}

/** Minimal read-only GET/HEAD transport with timeouts and a byte cap. */
export function createNodeTransport(): HttpTransport {
  return {
    request(request: TransportRequest): Promise<TransportResponse> {
      return new Promise<TransportResponse>((resolve, reject) => {
        const url = new URL(request.url);
        const client = url.protocol === 'https:' ? https : http;
        const startedAt = Date.now();
        let settled = false;
        let ttfbMs: number | null = null;
        let timedOut = false;
        let truncated = false;

        const finish = (
          statusCode: number,
          headers: http.IncomingHttpHeaders,
          body: Buffer,
        ): void => {
          if (settled) {
            return;
          }
          settled = true;
          resolve({
            url: request.url,
            statusCode,
            headers: normalizeHeaders(headers),
            body: new Uint8Array(body),
            ttfbMs,
            truncated,
          });
        };

        const req = client.request(url, {
          method: request.method,
          headers: request.headers,
        }, (res) => {
          ttfbMs = Date.now() - startedAt;
          const chunks: Buffer[] = [];
          let total = 0;
          res.on('data', (chunk: Buffer) => {
            if (settled) {
              return;
            }
            const remaining = request.maxBytes - total;
            if (chunk.length > remaining) {
              truncated = true;
              if (remaining > 0) {
                chunks.push(chunk.subarray(0, remaining));
                total += remaining;
              }
              finish(res.statusCode ?? 0, res.headers, Buffer.concat(chunks));
              res.destroy();
              req.destroy();
              return;
            }
            chunks.push(chunk);
            total += chunk.length;
          });
          res.on('end', () => {
            finish(res.statusCode ?? 0, res.headers, Buffer.concat(chunks));
          });
          res.on('error', (error) => {
            if (!settled) {
              settled = true;
              reject(error);
            }
          });
        });

        req.setTimeout(request.timeoutMs, () => {
          timedOut = true;
          req.destroy(new Error('timeout'));
        });
        req.on('error', (error) => {
          if (settled) {
            return;
          }
          settled = true;
          if (timedOut) {
            reject(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }));
            return;
          }
          reject(error);
        });

        if (request.signal !== undefined) {
          if (request.signal.aborted) {
            req.destroy(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          } else {
            request.signal.addEventListener('abort', () => {
              req.destroy(Object.assign(new Error('aborted'), { name: 'AbortError' }));
            }, { once: true });
          }
        }
        req.end();
      });
    },
  };
}
