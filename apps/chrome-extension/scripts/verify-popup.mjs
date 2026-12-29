import { chromium } from 'playwright';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const extensionPath = join(root, 'dist');
const compiledCss = await readFile(join(extensionPath, 'popup', 'popup.css'), 'utf8');
if (!compiledCss.includes('.issue-row') || !compiledCss.includes('.screen')) throw new Error('Compiled popup is missing layout CSS.');
function browserPath() {
  if (process.env['CHROMIUM_EXECUTABLE']) return process.env['CHROMIUM_EXECUTABLE'];
  if (existsSync(chromium.executablePath())) return chromium.executablePath();
  const cache = process.env['LOCALAPPDATA'] ? join(process.env['LOCALAPPDATA'], 'ms-playwright') : join(homedir(), '.cache', 'ms-playwright');
  if (!existsSync(cache)) throw new Error('No local Chromium executable found.');
  for (const folder of readdirSync(cache).filter((name) => /^chromium-\d+$/.test(name)).sort().reverse()) {
    const path = join(cache, folder, process.platform === 'win32' ? 'chrome-win64/chrome.exe' : 'chrome-linux/chrome');
    if (existsSync(path)) return path;
  }
  throw new Error('No local Chromium executable found.');
}
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium', headless: true,
  executablePath: browserPath(),
  args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
});
try {
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 15000 });
  const id = new URL(worker.url()).host;
  const page = await context.newPage();
  await page.setViewportSize({ width: 360, height: 600 });
  await page.goto(`chrome-extension://${id}/popup/popup.html`);
  await page.locator('.header').waitFor();
  const initial = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    bodyWidth: document.body.getBoundingClientRect().width,
    appHeight: document.querySelector('.app').getBoundingClientRect().height,
    viewportHeight: window.innerHeight,
    horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
  }));
  if (initial.width !== 360 || initial.bodyWidth !== 360 || initial.appHeight < 100 || initial.horizontalOverflow) throw new Error(`Initial popup layout failed: ${JSON.stringify(initial)}`);
  const artifacts = join(root, 'test-artifacts');
  await mkdir(artifacts, { recursive: true });
  await page.locator('.app').screenshot({ path: join(artifacts, 'initial.png') });

  const fixture = {
    ok: true, localBusinessApplicable: true,
    report: {
      target: { url: 'https://example.com/' }, startedAt: '2026-01-01T00:00:00Z', finishedAt: '2026-01-01T00:00:01Z', durationMs: 1000,
      findings: Array.from({ length: 24 }, (_, index) => ({ id: `test-${index}`, ruleId: `technical-seo.test-${index}`, category: 'technical-seo', severity: 'medium', confidence: 'high', classification: 'confirmed', title: `Test finding ${index}`, description: `Evidence ${index}`, evidence: [{ type: 'html', selector: `#item-${index}` }], recommendation: 'Review the element.' })),
      results: [], summary: { totalFindings: 24, bySeverity: { critical: 0, high: 0, medium: 24, low: 0, info: 0 }, byCategory: { 'technical-seo': 24 }, rulesRegistered: 146, rulesExecuted: 146, rulesErrored: 0, rulesSkipped: 0 },
    },
    discovery: { business: { names: ['Example'], addresses: [], phones: [], emails: [], hours: [], maps: [], social: [] }, schema: { types: [], entities: [], syntaxErrors: [], jsonLdParseErrors: 0, microdataScopes: 0, rdfaScopes: 0 } },
  };
  const patched = await page.evaluate((response) => {
    try {
      chrome.tabs.query = async () => [{ id: 1, url: 'https://example.com/' }];
      chrome.runtime.sendMessage = async () => response;
      return true;
    } catch { return false; }
  }, fixture);
  if (!patched) throw new Error('Could not inject the populated layout fixture into the extension page.');
  // Opened as a tab, the popup first sees its own chrome-extension:// page and shows the can't-audit screen.
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByRole('button', { name: 'Audit this page' }).click();
  // A finished audit goes straight to Results.
  await page.locator('.issue-list').waitFor();
  await page.locator('.psi-card').waitFor();
  await page.getByRole('button', { name: /^SEO\s*\d+$/ }).click();
  await page.getByRole('radio', { name: 'Med' }).click();
  await page.getByRole('button', { name: /Test finding 0\b/ }).click();
  const populated = await page.evaluate(() => {
    const app = document.querySelector('.app'); const results = document.querySelector('.screen');
    return {
      width: document.documentElement.scrollWidth,
      appHeight: app.getBoundingClientRect().height,
      resultsHeight: results.getBoundingClientRect().height,
      resultsScrollHeight: results.scrollHeight,
      resultsClientHeight: results.clientHeight,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      bodyScrolls: document.body.scrollHeight > document.body.clientHeight,
    };
  });
  if (populated.width !== 360 || populated.appHeight > 600 || populated.resultsScrollHeight <= populated.resultsClientHeight || populated.horizontalOverflow || populated.bodyScrolls) throw new Error(`Populated popup layout failed: ${JSON.stringify(populated)}`);
  await page.locator('.app').screenshot({ path: join(artifacts, 'populated.png') });
  console.log(JSON.stringify({ initial, populated, extensionId: id }, null, 2));
} finally {
  await context.close();
}
