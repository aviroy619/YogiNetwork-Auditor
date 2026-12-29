import { describe, expect, it } from 'vitest';
import { createClient } from 'redis';
import { QuotaError, runCachedPsi } from '../src/service.js';
import type { PsiResult } from '../src/normalize.js';

function fakeStore(): ReturnType<typeof createClient> {
  const values = new Map<string, string>();
  return {
    get: async (key: string) => values.get(key) ?? null,
    set: async (key: string, value: string, options: { NX?: boolean }) => {
      if (options.NX && values.has(key)) return null;
      values.set(key, value); return 'OK';
    },
    del: async (key: string) => { values.delete(key); return 1; },
    exists: async (key: string) => Number(values.has(key)),
    mGet: async (keys: string[]) => keys.map((key) => values.get(key) ?? null),
    eval: async (_script: string, options: { keys: string[]; arguments: string[] }) => {
      if (!options.arguments.length) { options.keys.forEach((key) => values.set(key, String(Math.max(0, Number(values.get(key) ?? 0) - 1)))); return 1; }
      const blocked = options.keys.findIndex((key, index) => Number(values.get(key) ?? 0) >= Number(options.arguments[index]));
      if (blocked >= 0) return blocked + 1;
      options.keys.forEach((key) => values.set(key, String(Number(values.get(key) ?? 0) + 1))); return 0;
    },
  } as unknown as ReturnType<typeof createClient>;
}
const sample: PsiResult = { url: 'https://example.com/', strategy: 'mobile', fetchedAt: '2026-01-01', scores: { performance: 90, accessibility: 80, seo: 70, 'best-practices': 60 }, metrics: {}, findings: [], fieldInpMs: null };
function options(store: ReturnType<typeof createClient>) { return { store, url: sample.url, strategy: sample.strategy, keys: ['install', 'ip', 'global'], limits: { installation: 1, ip: 2, global: 3 }, timeoutMs: 1000 }; }

describe('PageSpeed cache and quota', () => {
  it('does not charge cached responses and limits uncached requests', async () => {
    const store = fakeStore(); let calls = 0;
    const first = await runCachedPsi({ ...options(store), run: async () => { calls++; return sample; } });
    const second = await runCachedPsi({ ...options(store), run: async () => { calls++; return sample; } });
    expect([first.cached, first.remaining, second.cached, second.remaining, calls]).toEqual([false, 0, true, 0, 1]);
    await expect(runCachedPsi({ ...options(store), strategy: 'desktop', run: async () => sample })).rejects.toBeInstanceOf(QuotaError);
  });
  it('shares a concurrent result across installations', async () => {
    const store = fakeStore(); let finish!: (value: PsiResult) => void; let done!: () => void;
    const first = runCachedPsi({ ...options(store), run: () => new Promise((resolve) => { finish = resolve; }) });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const completed = new Promise<void>((resolve) => { done = resolve; });
    const second = runCachedPsi({ ...options(store), keys: ['other', 'other-ip', 'global'], run: async () => { throw new Error('duplicate run'); }, wait: async () => completed });
    finish(sample); const result = await first; done();
    expect(result.cached).toBe(false);
    expect((await second).cached).toBe(true);
  });
  it('waits through 90 polls for a shared result within the configured timeout', async () => {
    const store = fakeStore(); let finish!: (value: PsiResult) => void; let waits = 0;
    const first = runCachedPsi({ ...options(store), timeoutMs: 120000, run: () => new Promise((resolve) => { finish = resolve; }) });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const second = runCachedPsi({ ...options(store), timeoutMs: 120000, keys: ['other', 'other-ip', 'global'], wait: async () => { waits += 1; if (waits === 90) finish(sample); } , run: async () => { throw new Error('duplicate run'); } });
    await first;
    expect((await second).cached).toBe(true);
    expect(waits).toBe(90);
  });
  it('refunds failed upstream requests', async () => {
    const store = fakeStore();
    await expect(runCachedPsi({ ...options(store), run: async () => { throw new Error('Google failed'); } })).rejects.toThrow('Google failed');
    expect((await runCachedPsi({ ...options(store), run: async () => sample })).remaining).toBe(0);
  });
});
