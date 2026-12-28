import { createServer } from 'node:net';
import lighthouse from 'lighthouse';
import type { LighthouseRunner, RawLhr } from './types.js';

/** Shape of Lighthouse's programmatic entry point, which returns `{ lhr }` or undefined. */
type LighthouseEntry = (url: string, flags: Record<string, unknown>) => Promise<{ lhr: RawLhr } | undefined>;

const DESKTOP_SCREEN = { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false };

/**
 * Default runner: attaches Lighthouse to an already running Chromium through its
 * remote debugging port. Performance category only; no report files are written.
 */
export const defaultLighthouseRunner: LighthouseRunner = async (request) => {
  const run = lighthouse as unknown as LighthouseEntry;
  const flags: Record<string, unknown> = {
    port: request.port,
    output: 'json',
    logLevel: 'error',
    onlyCategories: ['performance'],
    formFactor: request.formFactor,
    throttlingMethod: request.throttlingMethod,
    maxWaitForLoad: request.timeoutMs,
  };
  if (request.formFactor === 'desktop') {
    flags['screenEmulation'] = DESKTOP_SCREEN;
  }
  const result = await run(request.url, flags);
  if (result === undefined) {
    throw new Error('Lighthouse returned no result.');
  }
  return result.lhr;
};

/** Picks a free local TCP port for the remote debugging endpoint. */
export function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        server.close();
        reject(new Error('Could not determine a free debugging port.'));
        return;
      }
      const port = address.port;
      server.close(() => resolve(port));
    });
  });
}
