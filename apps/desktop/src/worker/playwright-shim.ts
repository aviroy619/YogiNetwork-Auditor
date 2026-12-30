import { existsSync } from 'node:fs';
import { chromium as playwrightChromium, type Browser } from 'playwright-core';

/**
 * Stands in for the "playwright" package inside the audit engine.
 * It opens the Edge or Chrome that is already on the computer, so nothing extra has to be downloaded.
 */
async function launch(options: { headless?: boolean } = {}): Promise<Browser> {
  const headless = options.headless ?? true;
  const custom = process.env['YOGI_BROWSER_PATH'];
  if (custom !== undefined && existsSync(custom)) {
    return playwrightChromium.launch({ headless, executablePath: custom });
  }
  let lastError: unknown;
  for (const channel of ['msedge', 'chrome']) {
    try {
      return await playwrightChromium.launch({ headless, channel });
    } catch (error) {
      lastError = error;
    }
  }
  const missing = /not found|doesn't exist|is not installed/i.test(lastError instanceof Error ? lastError.message : '');
  throw new Error(missing
    ? 'Browser checks need Microsoft Edge or Google Chrome, and neither was found on this computer.'
    : 'Microsoft Edge or Google Chrome could not be started for the browser checks.');
}

export const chromium = { launch };
