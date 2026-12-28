import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEWPORTS, runBrowserAudit } from '../src/index.js';
import { FakeBrowser, publicDnsLookup } from './helpers.js';

const PUBLIC_TARGET = 'https://example.test/contact';
const primaryViewport = DEFAULT_VIEWPORTS[0]!;

function launcherFor(fake: FakeBrowser) {
  return async () => fake.asBrowser();
}

describe('runBrowserAudit (mocked browser)', () => {
  it('renders desktop and mobile in isolated contexts with downloads disabled', async () => {
    const fake = new FakeBrowser();
    const result = await runBrowserAudit(
      { targets: [{ url: PUBLIC_TARGET }] },
      { launch: launcherFor(fake), dnsLookup: publicDnsLookup },
    );

    expect(fake.contextOptions).toHaveLength(2);
    expect(fake.contextOptions[0]).toMatchObject({
      acceptDownloads: false,
      serviceWorkers: 'block',
      isMobile: false,
      viewport: { width: 1366, height: 768 },
    });
    expect(fake.contextOptions[1]).toMatchObject({
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
      viewport: { width: 390, height: 844 },
    });
    expect(fake.contextsClosed).toBe(2);
    expect(fake.browserClosed).toBe(true);

    expect(result.status).toBe('completed');
    const page = result.pages[0]!;
    expect(page.status).toBe('audited');
    expect(page.viewports.map((snapshot) => snapshot.viewport.name)).toEqual(['desktop', 'mobile']);
    expect(page.provenance?.layers).toEqual({
      staticHtml: 'rendered-html',
      rendered: true,
      measured: true,
      passiveNetwork: true,
    });
    expect(page.limitations.join(' ')).toContain('never clicked');
    expect(page.audit?.conversion).toBeDefined();
  });

  it('blocks private, loopback and non-HTTP destinations before launching any browser', async () => {
    let launches = 0;
    const result = await runBrowserAudit(
      { targets: [{ url: 'http://127.0.0.1/admin' }, { url: 'http://10.0.0.5/' }, { url: 'file:///etc/passwd' }] },
      {
        launch: async () => {
          launches += 1;
          return new FakeBrowser().asBrowser();
        },
      },
    );

    expect(result.pages.map((page) => page.status)).toEqual(['blocked', 'blocked', 'blocked']);
    expect(launches).toBe(0);
    expect(result.status).toBe('failed');
    expect(result.auditData).toBeNull();
  });

  it('blocks unsafe subresources and retains only redacted network activity', async () => {
    const fake = new FakeBrowser({
      subresources: [
        'http://10.0.0.5/pixel.gif',
        'https://example.test/app.js',
        'https://analytics.example.net/collect?email=user@example.test&v=1',
      ],
    });
    const result = await runBrowserAudit(
      { targets: [{ url: PUBLIC_TARGET }], viewports: [primaryViewport], settleMs: 0 },
      { launch: launcherFor(fake), dnsLookup: publicDnsLookup },
    );

    expect(fake.routeDecisions).toEqual([
      { url: 'http://10.0.0.5/pixel.gif', decision: 'abort', reason: 'blockedbyclient' },
      { url: 'https://example.test/app.js', decision: 'continue' },
      { url: 'https://analytics.example.net/collect?email=user@example.test&v=1', decision: 'continue' },
    ]);
    const network = result.pages[0]!.viewports[0]!.network;
    expect(network.blockedCount).toBe(1);
    const serialized = JSON.stringify(network.observations);
    expect(serialized).not.toContain('user@example.test');
    expect(serialized).toContain('redacted');
  });

  it('keeps browser concurrency at 1 by default and honours an explicit higher value', async () => {
    const targets = [{ url: 'https://example.test/a' }, { url: 'https://example.test/b' }];

    const defaultRun = new FakeBrowser({ latencyMs: 5 });
    await runBrowserAudit(
      { targets, viewports: [primaryViewport], settleMs: 0 },
      { launch: launcherFor(defaultRun), dnsLookup: publicDnsLookup },
    );
    expect(defaultRun.maxInFlight).toBe(1);

    const parallelRun = new FakeBrowser({ latencyMs: 20 });
    await runBrowserAudit(
      { targets, viewports: [primaryViewport], settleMs: 0, concurrency: 2 },
      { launch: launcherFor(parallelRun), dnsLookup: publicDnsLookup },
    );
    expect(parallelRun.maxInFlight).toBe(2);
  });

  it('caps the number of rendered pages and reports the truncation', async () => {
    const fake = new FakeBrowser();
    const result = await runBrowserAudit(
      {
        targets: [{ url: 'https://example.test/1' }, { url: 'https://example.test/2' }, { url: 'https://example.test/3' }],
        viewports: [primaryViewport],
        maxPages: 2,
        settleMs: 0,
      },
      { launch: launcherFor(fake), dnsLookup: publicDnsLookup },
    );

    expect(result.pages).toHaveLength(2);
    expect(fake.gotoUrls).toEqual(['https://example.test/1', 'https://example.test/2']);
    expect(result.limitations.join(' ')).toContain('maxPages');
  });

  it('isolates a failing page, redacts its error and reports a partial result', async () => {
    const fake = new FakeBrowser({ failUrls: ['https://example.test/broken'] });
    const result = await runBrowserAudit(
      {
        targets: [{ url: 'https://example.test/ok' }, { url: 'https://example.test/broken' }],
        viewports: [primaryViewport],
        settleMs: 0,
      },
      { launch: launcherFor(fake), dnsLookup: publicDnsLookup },
    );

    expect(result.pages.map((page) => page.status)).toEqual(['audited', 'failed']);
    expect(result.status).toBe('partial');
    expect(result.pages[1]!.error).toBeDefined();
    expect(result.pages[1]!.error).not.toContain('abc123');
    expect(result.auditData).not.toBeNull();
  });

  it('returns cancelled without launching a browser when the signal is already aborted', async () => {
    let launches = 0;
    const controller = new AbortController();
    controller.abort();
    const result = await runBrowserAudit(
      { targets: [{ url: PUBLIC_TARGET }], signal: controller.signal },
      {
        launch: async () => {
          launches += 1;
          return new FakeBrowser().asBrowser();
        },
        dnsLookup: publicDnsLookup,
      },
    );

    expect(result.status).toBe('cancelled');
    expect(result.pages.map((page) => page.status)).toEqual(['cancelled']);
    expect(launches).toBe(0);
  });

  it('never claims unmeasured checks as verified', async () => {
    const fake = new FakeBrowser();
    const result = await runBrowserAudit(
      { targets: [{ url: PUBLIC_TARGET }], viewports: [primaryViewport], settleMs: 0 },
      { launch: launcherFor(fake), dnsLookup: publicDnsLookup },
    );

    const ids = result.unverified.map((check) => check.id);
    expect(ids).toContain('browser.consent');
    expect(ids).toContain('lighthouse.metrics');
    expect(ids).not.toContain('browser.visibility');
    expect(result.auditData?.technicalSeo.site.crawlCoverage).toEqual({
      sufficient: false,
      pagesAudited: 1,
      pagesDiscovered: null,
    });
  });

  it('uses configured viewports only', async () => {
    const fake = new FakeBrowser();
    await runBrowserAudit(
      {
        targets: [{ url: PUBLIC_TARGET }],
        viewports: [{ name: 'mobile', width: 320, height: 640, deviceScaleFactor: 2, isMobile: true }],
        settleMs: 0,
      },
      { launch: launcherFor(fake), dnsLookup: publicDnsLookup },
    );

    expect(fake.contextOptions).toHaveLength(1);
    expect(fake.contextOptions[0]).toMatchObject({ viewport: { width: 320, height: 640 }, isMobile: true });
  });

  it('rejects invalid configuration before any navigation', async () => {
    await expect(runBrowserAudit({ targets: [] })).rejects.toThrow(RangeError);
    await expect(
      runBrowserAudit({
        targets: [{ url: PUBLIC_TARGET }],
        viewports: [primaryViewport, primaryViewport],
      }),
    ).rejects.toThrow(RangeError);
  });
});
