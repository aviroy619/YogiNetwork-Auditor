import { createClient } from 'redis';
type QuotaRedis = Pick<ReturnType<typeof createClient>, 'eval' | 'mGet'>;

export interface Limits { installation: number; ip: number; global: number; }
export function quotaKeys(installation: string, ip: string, date = new Date()): string[] {
  const day = date.toISOString().slice(0, 10);
  return [`quota:${day}:install:${installation}`, `quota:${day}:ip:${ip}`, `quota:${day}:global`];
}
const reserveScript = `
for i=1,#KEYS do if tonumber(redis.call('GET',KEYS[i]) or '0') >= tonumber(ARGV[i]) then return i end end
for i=1,#KEYS do redis.call('INCR',KEYS[i]); if redis.call('TTL',KEYS[i]) < 0 then redis.call('EXPIRE',KEYS[i],ARGV[4]) end end
return 0`;
const releaseScript = `for i=1,#KEYS do if tonumber(redis.call('GET',KEYS[i]) or '0') > 0 then redis.call('DECR',KEYS[i]) end end return 1`;
export async function reserve(client: QuotaRedis, keys: string[], limits: Limits, ttlSeconds: number): Promise<number> {
  return Number(await client.eval(reserveScript, { keys, arguments: [limits.installation, limits.ip, limits.global, ttlSeconds].map(String) }));
}
export async function release(client: QuotaRedis, keys: string[]): Promise<void> {
  await client.eval(releaseScript, { keys, arguments: [] });
}
export async function remaining(client: QuotaRedis, keys: string[], limits: Limits): Promise<number> {
  const counts = await client.mGet(keys);
  return Math.max(0, Math.min(limits.installation - Number(counts[0] ?? 0), limits.ip - Number(counts[1] ?? 0), limits.global - Number(counts[2] ?? 0)));
}
export function secondsUntilUtcMidnight(now = new Date()): number {
  return Math.max(1, Math.ceil((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime()) / 1000));
}
