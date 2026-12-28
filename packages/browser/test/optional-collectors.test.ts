import { describe, expect, it } from 'vitest';
import { AXE_DISCLAIMER, EMPTY_AXE_COUNTS, type AxeCollectionResult } from '@yoginetwork/axe';
import { createLighthouseCollector, type RawLhr } from '@yoginetwork/lighthouse';
import { runBrowserAudit, type AxePageRunner } from '../src/index.js';
import { FakeBrowser, publicDnsLookup } from './helpers.js';

const TARGET = 'https://example.test/contact';
const RAW_LHR: RawLhr = {
  lighthouseVersion: '12.2.0',
  configSettings: { throttlingMethod: 'simulate' },
  categories: { performance: { score: 0.9 } },
  audits: { 'largest-contentful-paint': { id: 'largest-contentful-paint', numericValue: 2000 } },
};

function noopLauncher() {
  return async () => ({ close: async () => undefined });
}

function axeResult(): AxeCollectionResult {
  return {
    status: 'completed',
    results: { violations: [], passes: [], incomplete: [], inapplicable: [] },
    counts: { ...EMPTY_AXE_COUNTS },
    violationWcagTags: [],
    disclaimer: AXE_DISCLAIMER,
  };
}

const fakeAxe: AxePageRunner = async () => axeResult();

describe('optional collectors (mocked)', () => {
  it('keeps Lighthouse and axe off by default so lightweight audits never load them', async () => {
    let lighthouseCalls = 0;
    let axeCalls = 0;
    const fake = new FakeBrowser();
    const result = await runBrowserAudit(
      { targets: [{ url: TARGET }], viewports: [{ name: 'desktop', width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false }], settleMs: 0 },
      {
        launch: async () => fake.asBrowser(),
        dnsLookup: publicDnsLookup,
        runAxe: async () => {
          axeCalls += 1;
          return axeResult();
        },
        lighthouse: createLighthouseCollector({
          acceptUngatedSubresources: true,
          launchBrowser: async () => {
            lighthouseCalls += 1;
            return { close: async () => undefined };
          },
        }),
      },
    );
    expect(result.pages[0]!.status).toBe('audited');
    expect(result.pages[0]!.lighthouse).toBeUndefined();
    expect(result.pages[0]!.viewports[0]!.axe).toBeUndefined();
    expect(lighthouseCalls).toBe(0);
    expect(axeCalls).toBe(0);
  });

  it('attaches axe results per viewport when enabled', async () => {
    const fake = new FakeBrowser();
    const result = await runBrowserAudit(
      {
        targets: [{ url: TARGET }],
        viewports: [{ name: 'desktop', width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false }],
        settleMs: 0,
        axe: { enabled: true, tags: ['wcag2a'] },
      },
      { launch: async () => fake.asBrowser(), dnsLookup: publicDnsLookup, runAxe: fakeAxe },
    );
    expect(result.pages[0]!.viewports[0]!.axe?.status).toBe('completed');
    expect(result.pages[0]!.viewports[0]!.axe?.disclaimer).toContain('do not establish WCAG conformance');
  });

  it('runs Lab-only Lighthouse, attaches the report and drops the unverified metrics entry', async () => {
    const fake = new FakeBrowser();
    const result = await runBrowserAudit(
      {
        targets: [{ url: TARGET }],
        viewports: [{ name: 'desktop', width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false }],
        settleMs: 0,
        lighthouse: { enabled: true, formFactors: ['mobile'] },
      },
      {
        launch: async () => fake.asBrowser(),
        dnsLookup: publicDnsLookup,
        lighthouse: createLighthouseCollector({
          acceptUngatedSubresources: true,
          launchBrowser: noopLauncher(),
          getFreePort: async () => 9400,
          runner: async () => RAW_LHR,
        }),
      },
    );
    const page = result.pages[0]!;
    expect(page.lighthouse?.[0]).toMatchObject({ status: 'completed', labOnly: true, formFactor: 'mobile' });
    expect(page.audit?.performance.lighthouse?.performanceScore).toBe(0.9);
    expect(page.audit?.performance.field).toBeUndefined();
    expect(page.limitations.join(' ')).toContain('lab data only');
    expect(result.unverified.map((check) => check.id)).not.toContain('lighthouse.metrics');
  });

  it('isolates a failing Lighthouse run: the page is still audited and the failure is recorded', async () => {
    const fake = new FakeBrowser();
    const result = await runBrowserAudit(
      {
        targets: [{ url: TARGET }, { url: 'https://example.test/other' }],
        viewports: [{ name: 'desktop', width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false }],
        settleMs: 0,
        lighthouse: { enabled: true, formFactors: ['mobile'] },
      },
      {
        launch: async () => fake.asBrowser(),
        dnsLookup: publicDnsLookup,
        lighthouse: createLighthouseCollector({
          acceptUngatedSubresources: true,
          launchBrowser: noopLauncher(),
          getFreePort: async () => 9401,
          runner: async () => {
            throw new Error('Chrome crashed at https://example.test/x?session=secret');
          },
        }),
      },
    );
    expect(result.pages.map((page) => page.status)).toEqual(['audited', 'audited']);
    expect(result.pages[0]!.lighthouse?.[0]?.status).toBe('failed');
    expect(result.pages[0]!.audit?.performance.lighthouse).toBeUndefined();
    expect(result.pages[0]!.limitations.join(' ')).toContain('Lighthouse mobile failed');
    expect(JSON.stringify(result.pages[0]!.lighthouse)).not.toContain('secret');
  });

  it('refuses Lighthouse runs unless ungated subresource loading is accepted', async () => {
    let launches = 0;
    const fake = new FakeBrowser();
    const result = await runBrowserAudit(
      {
        targets: [{ url: TARGET }],
        viewports: [{ name: 'desktop', width: 1366, height: 768, deviceScaleFactor: 1, isMobile: false }],
        settleMs: 0,
        lighthouse: { enabled: true, formFactors: ['mobile'] },
      },
      {
        launch: async () => fake.asBrowser(),
        dnsLookup: publicDnsLookup,
        lighthouse: createLighthouseCollector({
          launchBrowser: async () => {
            launches += 1;
            return { close: async () => undefined };
          },
          runner: async () => RAW_LHR,
        }),
      },
    );
    expect(result.pages[0]!.lighthouse?.[0]?.status).toBe('blocked');
    expect(launches).toBe(0);
  });
});
