import { readFile } from 'node:fs/promises';
import type { HttpTransport } from '@yoginetwork/auditor';
import type { AuditSettings, WorkerMessage } from '../shared/types.js';
import { plainError, runAudit, type RunOptions } from './run.js';

interface ParentPort {
  on(event: 'message', listener: (event: { data: unknown }) => void): void;
  postMessage(message: WorkerMessage): void;
}

const port = (process as unknown as { parentPort: ParentPort }).parentPort;
const controller = new AbortController();
let started = false;

/** Automated tests read a made-up website from a file. The installed app never sets this. */
async function fixtureOptions(): Promise<Pick<RunOptions, 'transport' | 'dnsLookup'>> {
  const file = process.env['YOGI_TEST_SITE'];
  if (file === undefined) return {};
  const site = JSON.parse(await readFile(file, 'utf8')) as Record<string, string>;
  const transport: HttpTransport = {
    request: async (request) => {
      await new Promise((resolve) => setTimeout(resolve, 40));
      const body = site[new URL(request.url).pathname];
      return {
        url: request.url,
        statusCode: body === undefined ? 404 : 200,
        headers: { 'content-type': request.url.endsWith('.xml') ? 'application/xml' : 'text/html; charset=utf-8' },
        body: new TextEncoder().encode(body ?? 'Not found'),
        ttfbMs: 120,
      };
    },
  };
  return { transport, dnsLookup: async () => ['93.184.216.34'] };
}

async function start(settings: AuditSettings): Promise<void> {
  try {
    const outcome = await runAudit(settings, {
      signal: controller.signal,
      onProgress: (progress) => port.postMessage({ type: 'progress', progress }),
      ...(await fixtureOptions()),
    });
    port.postMessage({ type: 'done', outcome });
  } catch (error) {
    port.postMessage({ type: 'error', message: plainError(error instanceof Error ? error.message : String(error)) });
  }
}

port.on('message', ({ data }) => {
  const message = data as { type: 'start'; settings: AuditSettings } | { type: 'cancel' };
  if (message.type === 'cancel') controller.abort();
  else if (!started) {
    started = true;
    void start(message.settings);
  }
});
