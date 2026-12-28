import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLighthouseCollector } from '../src/index.js';

/**
 * Opt-in local Lighthouse integration. Requires Playwright's Chromium:
 *   npx playwright install chromium
 * Enable with YOGI_LIGHTHOUSE_INTEGRATION=1. Uses a local page only; no PSI or CrUX.
 */
const ENABLED = process.env.YOGI_LIGHTHOUSE_INTEGRATION === '1';

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Lighthouse fixture</title>
<meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body><main><h1>Lighthouse fixture</h1><p>Local content for a lab run.</p></main></body></html>`;

describe.skipIf(!ENABLED)('Lighthouse against local Chromium (lab only)', () => {
  let server: Server;
  let baseUrl = '';

  beforeAll(async () => {
    server = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(PAGE);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('runs a mobile lab audit on a Playwright Chromium exposing a debugging port', async () => {
    const collector = createLighthouseCollector({
      acceptUngatedSubresources: true,
      launchBrowser: async ({ port }) => {
        const browser = await chromium.launch({ headless: true, args: [`--remote-debugging-port=${port}`] });
        return { close: () => browser.close() };
      },
    });
    const result = await collector.run({ url: `${baseUrl}/`, formFactor: 'mobile', timeoutMs: 120_000 });
    expect(result.status).toBe('completed');
    expect(result.labOnly).toBe(true);
    expect(result.metrics?.source).toBe('lighthouse');
    expect(result.report?.performanceScore).toBeGreaterThanOrEqual(0);
    expect(result.report?.throttlingMethod).toBe('simulate');
  }, 180_000);
});
