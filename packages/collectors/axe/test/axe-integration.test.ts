import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runAxeOnPage } from '../src/node.js';

/**
 * Opt-in local Chromium integration. Requires Playwright's Chromium:
 *   npx playwright install chromium
 * Enable with YOGI_AXE_INTEGRATION=1.
 */
const ENABLED = process.env.YOGI_AXE_INTEGRATION === '1';

const HTML = `<!doctype html>
<html lang="en"><head><title>Axe fixture</title></head>
<body>
  <main>
    <h1>Axe fixture</h1>
    <img src="/logo.png">
    <p style="color:#ccc;background:#fff">Low contrast text</p>
  </main>
</body></html>`;

describe.skipIf(!ENABLED)('axe-core against local Chromium', () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
  });

  afterAll(async () => {
    await browser.close();
  });

  it('reports known violations with original rule ids and never claims full WCAG conformance', async () => {
    const page = await browser.newPage({ javaScriptEnabled: true });
    try {
      await page.setContent(HTML);
      const result = await runAxeOnPage(page, { tags: ['wcag2a', 'wcag2aa'] });
      expect(result.status).toBe('completed');
      const ids = result.results?.violations?.map((violation) => violation.id) ?? [];
      expect(ids).toContain('image-alt');
      expect(result.results?.testEngine?.name).toBe('axe-core');
      expect(result.disclaimer).toContain('do not establish WCAG conformance');
    } finally {
      await page.close();
    }
  });
});
