import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runBrowserAudit } from '../src/index.js';

/**
 * Controlled local Chromium integration tests. They need Playwright's Chromium:
 *   npx playwright install chromium
 * and are skipped unless YOGI_BROWSER_INTEGRATION=1 is set.
 */
const ENABLED = process.env.YOGI_BROWSER_INTEGRATION === '1';

const PAGE = `<!doctype html>
<html lang="en">
<head><title>Integration page</title><meta name="viewport" content="width=device-width"></head>
<body>
  <main id="main">
    <h1>Integration heading</h1>
    <p>Text used by the integration audit.</p>
    <a class="btn btn-primary" href="/contact" data-testid="cta">Contact us</a>
    <div style="width: 900px"><span>Wide content that overflows small screens</span></div>
  </main>
  <div id="cookie-banner" class="cookie-banner" style="position: fixed; bottom: 0; left: 0; width: 100%; height: 80px; background: #eee">
    <p>We use cookies.</p>
    <button>Accept all</button>
    <button>Reject</button>
  </div>
  <script>
    document.addEventListener('click', function () { fetch('/clicked'); });
  </script>
</body>
</html>`;

describe.skipIf(!ENABLED)('browser audit with local Chromium', () => {
  let server: Server;
  let baseUrl = '';
  let clickBeacons = 0;

  beforeAll(async () => {
    server = createServer((request, response) => {
      if (request.url === '/clicked') {
        clickBeacons += 1;
        response.writeHead(204);
        response.end();
        return;
      }
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(PAGE);
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it('renders desktop and mobile, measures layout and consent, and never clicks', async () => {
    clickBeacons = 0;
    const result = await runBrowserAudit({
      targets: [{ url: `${baseUrl}/contact` }],
      allowPrivateAddresses: true,
      settleMs: 200,
      navigationTimeoutMs: 20_000,
    });

    expect(result.status).toBe('completed');
    const page = result.pages[0]!;
    expect(page.status).toBe('audited');
    const desktop = page.viewports.find((snapshot) => snapshot.viewport.name === 'desktop')!;
    const mobile = page.viewports.find((snapshot) => snapshot.viewport.name === 'mobile')!;

    expect(desktop.dom.headings[0]?.text).toBe('Integration heading');
    expect(desktop.response?.statusCode).toBe(200);
    expect(mobile.dom.document.horizontalOverflowPx).toBeGreaterThan(0);
    expect(desktop.dom.ctas.find((cta) => cta.text === 'Contact us')?.visible).toBe(true);
    expect(desktop.dom.consent.detected).toBe(true);
    expect(desktop.dom.consent.recorded).toBe('unknown');
    expect(clickBeacons).toBe(0);
    expect(page.provenance?.layers.measured).toBe(true);
  });

  it('blocks a private loopback destination when private addresses are not allowed', async () => {
    const result = await runBrowserAudit({ targets: [{ url: `${baseUrl}/contact` }] });
    expect(result.pages[0]!.status).toBe('blocked');
    expect(result.status).toBe('failed');
  });
});
