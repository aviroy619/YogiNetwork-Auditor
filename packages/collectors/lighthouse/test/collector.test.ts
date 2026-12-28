import { describe, expect, it } from 'vitest';
import { createLighthouseCollector, normalizeLighthouseResult, type LighthouseBrowserHandle, type RawLhr } from '../src/index.js';

const LHR: RawLhr = {
  lighthouseVersion: '12.2.0',
  fetchTime: '2026-01-01T00:00:00.000Z',
  configSettings: {
    formFactor: 'mobile',
    throttlingMethod: 'simulate',
    throttling: { rttMs: 150, throughputKbps: 1638.4, requestLatencyMs: 562.5, downloadThroughputKbps: 1474.56, uploadThroughputKbps: 675, cpuSlowdownMultiplier: 4 },
    emulatedUserAgent: 'Mozilla/5.0 (Linux; Android 11) Chrome/120',
  },
  categories: { performance: { score: 0.72 } },
  audits: {
    'largest-contentful-paint': { id: 'largest-contentful-paint', score: 0.5, numericValue: 3100, displayValue: '3.1 s' },
    'cumulative-layout-shift': { id: 'cumulative-layout-shift', score: 0.9, numericValue: 0.04 },
    'total-blocking-time': { id: 'total-blocking-time', score: 0.8, numericValue: 210 },
    'first-contentful-paint': { id: 'first-contentful-paint', score: 0.9, numericValue: 1500 },
    'speed-index': { id: 'speed-index', score: 0.7, numericValue: 3900 },
    'dom-size': { id: 'dom-size', score: 1, numericValue: 812 },
    'unused-javascript': {
      id: 'unused-javascript',
      score: 0.4,
      details: {
        type: 'opportunity',
        items: [{ url: 'https://example.test/app.js?token=abc', wastedBytes: 40000, wastedMs: 300, node: null }],
      },
    },
    'color-contrast': { id: 'color-contrast', score: 1 },
  },
};

const REQUEST = { url: 'https://example.test/', formFactor: 'mobile' as const };

function fakeLauncher(events: string[]) {
  return async (options: { port: number }): Promise<LighthouseBrowserHandle> => {
    events.push(`launch:${options.port}`);
    return { close: async () => void events.push('close') };
  };
}

describe('normalizeLighthouseResult', () => {
  it('maps lab metrics and keeps them labelled as lighthouse lab data', () => {
    const { report, metrics } = normalizeLighthouseResult(LHR, 'mobile');
    expect(metrics).toEqual({
      source: 'lighthouse',
      device: 'mobile',
      lcpMs: 3100,
      cls: 0.04,
      tbtMs: 210,
      fcpMs: 1500,
      speedIndexMs: 3900,
      mainThreadWorkMs: null,
      domNodes: 812,
    });
    expect(report.performanceScore).toBe(0.72);
    expect(report.lighthouseVersion).toBe('12.2.0');
    expect(report.throttlingMethod).toBe('simulate');
  });

  it('preserves throttling and emulation settings used for the run', () => {
    const { report } = normalizeLighthouseResult(LHR, 'mobile');
    expect(report.throttling).toMatchObject({ rttMs: 150, cpuSlowdownMultiplier: 4, throughputKbps: 1638.4 });
    expect(report.emulatedUserAgent).toContain('Android');
  });

  it('keeps opportunities with their items and drops unrelated audits', () => {
    const { report } = normalizeLighthouseResult(LHR, 'mobile');
    expect(Object.keys(report.audits ?? {}).sort()).toEqual([
      'cumulative-layout-shift',
      'dom-size',
      'first-contentful-paint',
      'largest-contentful-paint',
      'speed-index',
      'total-blocking-time',
      'unused-javascript',
    ]);
    expect(report.audits?.['unused-javascript']?.details?.items?.[0]).toMatchObject({ wastedBytes: 40000, wastedMs: 300 });
  });

  it('fails instead of producing partial metrics when Lighthouse reports a runtime error', () => {
    expect(() => normalizeLighthouseResult({ runtimeError: { code: 'NO_FCP' } }, 'mobile')).toThrow('NO_FCP');
  });

  it('never produces field data', () => {
    const result = normalizeLighthouseResult(LHR, 'mobile');
    expect(result).not.toHaveProperty('field');
    expect(result.metrics.source).toBe('lighthouse');
  });
});

describe('createLighthouseCollector', () => {
  it('refuses to run unless ungated subresource loading is explicitly accepted', async () => {
    const events: string[] = [];
    const collector = createLighthouseCollector({
      launchBrowser: fakeLauncher(events),
      runner: async () => LHR,
      getFreePort: async () => 9333,
    });
    const result = await collector.run(REQUEST);
    expect(result.status).toBe('blocked');
    expect(result.labOnly).toBe(true);
    expect(events).toEqual([]);
  });

  it('launches with a debugging port, runs once, normalizes and always closes the browser', async () => {
    const events: string[] = [];
    const requests: unknown[] = [];
    const collector = createLighthouseCollector({
      acceptUngatedSubresources: true,
      launchBrowser: fakeLauncher(events),
      getFreePort: async () => 9333,
      runner: async (request) => {
        requests.push(request);
        return LHR;
      },
    });
    const result = await collector.run(REQUEST);
    expect(result.status).toBe('completed');
    expect(result.metrics?.lcpMs).toBe(3100);
    expect(requests).toEqual([expect.objectContaining({ port: 9333, throttlingMethod: 'simulate', formFactor: 'mobile' })]);
    expect(events).toEqual(['launch:9333', 'close']);
  });

  it('reports a failed run and still closes the browser without throwing', async () => {
    const events: string[] = [];
    const collector = createLighthouseCollector({
      acceptUngatedSubresources: true,
      launchBrowser: fakeLauncher(events),
      getFreePort: async () => 9334,
      runner: async () => {
        throw new Error('Chrome crashed at https://example.test/page?session=secret');
      },
    });
    const result = await collector.run(REQUEST);
    expect(result.status).toBe('failed');
    expect(result.error).toContain('Chrome crashed');
    expect(result.error).not.toContain('secret');
    expect(events).toEqual(['launch:9334', 'close']);
  });

  it('times out a run that never finishes', async () => {
    const collector = createLighthouseCollector({
      acceptUngatedSubresources: true,
      launchBrowser: fakeLauncher([]),
      getFreePort: async () => 9335,
      runner: () => new Promise<RawLhr>(() => undefined),
    });
    const result = await collector.run({ ...REQUEST, timeoutMs: 50 });
    expect(result.status).toBe('failed');
    expect(result.error).toContain('timed out');
  });

  it('cancels a running audit when its signal aborts', async () => {
    const controller = new AbortController();
    const collector = createLighthouseCollector({
      acceptUngatedSubresources: true,
      launchBrowser: fakeLauncher([]),
      getFreePort: async () => 9336,
      runner: () => new Promise<RawLhr>(() => undefined),
    });
    const pending = collector.run({ ...REQUEST, signal: controller.signal, timeoutMs: 5_000 });
    controller.abort();
    const result = await pending;
    expect(result.status).toBe('cancelled');
  });

  it('runs at most one Lighthouse audit at a time', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const collector = createLighthouseCollector({
      acceptUngatedSubresources: true,
      launchBrowser: fakeLauncher([]),
      getFreePort: async () => 9337,
      runner: async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 10));
        inFlight -= 1;
        return LHR;
      },
    });
    const results = await Promise.all([collector.run(REQUEST), collector.run(REQUEST), collector.run(REQUEST)]);
    expect(results.map((result) => result.status)).toEqual(['completed', 'completed', 'completed']);
    expect(maxInFlight).toBe(1);
  });
});
