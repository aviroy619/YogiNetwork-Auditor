import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createClient } from 'redis';
import { normalizePublicUrl } from './safety.js';
import { normalizePsi, type Strategy } from './normalize.js';
import { quotaKeys, remaining, secondsUntilUtcMidnight } from './quota.js';
import { BusyError, QuotaError, runCachedPsi } from './service.js';
import { clientIp } from './proxy-ip.js';
import { decideOrigin } from './origin.js';

const port = Number(process.env['PORT'] ?? 8080);
const apiKey = process.env['GOOGLE_PSI_API_KEY'];
const configuredKey = typeof apiKey === 'string' && apiKey.length > 0 && !apiKey.startsWith('replace-with-');
const configuredOrigins = process.env['ALLOWED_ORIGIN'] ?? 'chrome-extension://replace-with-extension-id';
const limits = { installation: Number(process.env['DAILY_INSTALLATION_LIMIT'] ?? 10), ip: Number(process.env['DAILY_IP_LIMIT'] ?? 30), global: Number(process.env['GLOBAL_DAILY_LIMIT'] ?? 1000) };
const timeout = Number(process.env['PSI_TIMEOUT_MS'] ?? 120000);
const redis = createClient({ url: process.env['REDIS_URL'] ?? 'redis://127.0.0.1:6379' });
redis.on('error', () => {});

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(body));
}
function installationOf(req: IncomingMessage): string | null {
  const value = req.headers['x-installation-id'];
  return typeof value === 'string' && /^[a-f0-9-]{36}$/i.test(value) ? value.toLowerCase() : null;
}
function ipOf(req: IncomingMessage): string {
  return clientIp(req.socket.remoteAddress ?? 'unknown', req.headers['x-real-ip'], process.env['TRUSTED_PROXY_IPS'] ?? '');
}
async function readBody(req: IncomingMessage): Promise<unknown> {
  let body = '';
  for await (const chunk of req) { body += String(chunk); if (body.length > 4096) throw new Error('Request body too large.'); }
  try { return JSON.parse(body); } catch { throw new Error('Invalid JSON body.'); }
}

function logGoogleFailure(error: unknown, strategy: Strategy, target: string, key: string): void {
  const hostname = new URL(target).hostname;
  const message = (error instanceof Error ? error.message : String(error)).replaceAll(key, '[redacted]').slice(0, 200);
  const status = error instanceof Error && error.message.startsWith('Google PageSpeed returned HTTP ')
    ? (error.message.match(/^Google PageSpeed returned (HTTP \d+)/)?.[1] ?? 'HTTP error')
    : error instanceof Error ? error.name : 'Error';
  console.error(`${status} strategy=${strategy} hostname=${hostname} message=${message}`);
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.url === '/health' && req.method === 'GET') { const ok = redis.isReady && configuredKey; send(res, ok ? 200 : 503, { ok }); return; }
  const requestOrigin = req.headers.origin;
  const isQuotaGet = req.url === '/v1/quota' && req.method === 'GET';
  const originDecision = decideOrigin({ configured: configuredOrigins, requestOrigin, requiresOrigin: !isQuotaGet });
  if (!originDecision.allowed) { send(res, 403, { error: 'Origin not allowed.' }); return; }
  if (originDecision.matchedOrigin) res.setHeader('access-control-allow-origin', originDecision.matchedOrigin);
  res.setHeader('vary', 'Origin');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type, x-installation-id');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  const installation = installationOf(req);
  if (installation === null) { send(res, 400, { error: 'Invalid installation ID.' }); return; }
  const keys = quotaKeys(installation, ipOf(req));
  if (req.url === '/v1/quota' && req.method === 'GET') { send(res, 200, { remaining: await remaining(redis, keys, limits), resetsAt: new Date(Date.now() + secondsUntilUtcMidnight() * 1000).toISOString() }); return; }
  if (req.url !== '/v1/psi' || req.method !== 'POST') { send(res, 404, { error: 'Not found.' }); return; }
  if (!configuredKey || !apiKey) { send(res, 503, { error: 'PageSpeed service is not configured.' }); return; }
  let body: Record<string, unknown>;
  try { body = await readBody(req) as Record<string, unknown>; }
  catch (error) { send(res, 400, { error: error instanceof Error ? error.message : 'Invalid request body.' }); return; }
  if (body === null || typeof body !== 'object' || typeof body['url'] !== 'string' || !['mobile', 'desktop'].includes(String(body['strategy']))) { send(res, 400, { error: 'URL and device strategy are required.' }); return; }
  let url: string;
  try { url = await normalizePublicUrl(body['url']); } catch (error) { send(res, 400, { error: error instanceof Error ? error.message : 'Invalid URL.' }); return; }
  const strategy = body['strategy'] as Strategy;
  try {
    const result = await runCachedPsi({ store: redis, url, strategy, keys, limits, timeoutMs: timeout, run: async () => {
      const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
      endpoint.searchParams.set('url', url); endpoint.searchParams.set('strategy', strategy); endpoint.searchParams.set('key', apiKey);
      for (const category of ['PERFORMANCE', 'ACCESSIBILITY', 'SEO', 'BEST_PRACTICES']) endpoint.searchParams.append('category', category);
      const upstream = await fetch(endpoint, { signal: AbortSignal.timeout(timeout) });
      if (!upstream.ok) {
        let message = '';
        try {
          const payload: unknown = await upstream.json();
          if (payload && typeof payload === 'object' && 'error' in payload) {
            const error = payload.error;
            if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') message = ` ${error.message}`;
          }
        } catch { /* Keep the HTTP status when Google did not return JSON. */ }
        throw new Error(`Google PageSpeed returned HTTP ${upstream.status}.${message}`);
      }
      return normalizePsi(await upstream.json(), url, strategy);
    } });
    send(res, 200, result);
  } catch (error) {
    if (error instanceof QuotaError) send(res, 429, { error: error.message, remaining: 0 });
    else if (error instanceof BusyError) send(res, 503, { error: error.message });
    else { logGoogleFailure(error, strategy, url, apiKey); send(res, 502, { error: error instanceof Error && error.name === 'TimeoutError' ? 'PageSpeed timed out.' : 'PageSpeed test failed.' }); }
  }
}

await redis.connect();
createServer((req, res) => { void handle(req, res).catch(() => { if (!res.headersSent) send(res, 503, { error: 'Service unavailable.' }); }); }).listen(port);
