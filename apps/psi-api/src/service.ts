import { createHash, randomUUID } from 'node:crypto';
import { createClient } from 'redis';
import { release, remaining, reserve, secondsUntilUtcMidnight, type Limits } from './quota.js';
import type { PsiResult, Strategy } from './normalize.js';

type Store = ReturnType<typeof createClient>;
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
export class QuotaError extends Error {}
export class BusyError extends Error {}

/** Cache before quota reservation; only one caller can own the URL/device lock. */
export async function runCachedPsi(input: { store: Store; url: string; strategy: Strategy; keys: string[]; limits: Limits; timeoutMs: number; run: () => Promise<PsiResult>; wait?: (ms: number) => Promise<void> }): Promise<PsiResult & { cached: boolean; remaining: number }> {
  const { store, url, strategy, keys, limits, timeoutMs, run } = input;
  const digest = createHash('sha256').update(`${strategy}:${url}`).digest('hex');
  const cacheKey = `psi:cache:${digest}`; const lockKey = `psi:lock:${digest}`;
  const result = async (value: string, cached: boolean) => ({ ...JSON.parse(value) as PsiResult, cached, remaining: await remaining(store, keys, limits) });
  const hit = await store.get(cacheKey);
  if (hit) return result(hit, true);
  const owner = randomUUID();
  const lock = await store.set(lockKey, owner, { NX: true, EX: Math.ceil(timeoutMs / 1000) + 10 });
  if (lock !== 'OK') {
    const maxAttempts = Math.ceil(timeoutMs / 1000) + 10;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      await (input.wait ?? pause)(1000);
      const shared = await store.get(cacheKey);
      if (shared) return result(shared, true);
      if (!(await store.exists(lockKey))) break;
    }
    throw new BusyError('PageSpeed request is busy. Try again.');
  }
  let reserved = false;
  try {
    const completed = await store.get(cacheKey);
    if (completed) return result(completed, true);
    if (await reserve(store, keys, limits, secondsUntilUtcMidnight()) !== 0) throw new QuotaError('Daily PageSpeed quota reached.');
    reserved = true;
    const fresh = await run();
    await store.set(cacheKey, JSON.stringify(fresh), { EX: 86400 });
    reserved = false;
    return { ...fresh, cached: false, remaining: await remaining(store, keys, limits) };
  } catch (error) {
    if (reserved) await release(store, keys);
    throw error;
  } finally {
    if (await store.get(lockKey) === owner) await store.del(lockKey);
  }
}
