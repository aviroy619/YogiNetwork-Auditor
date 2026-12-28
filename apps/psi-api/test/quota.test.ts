import { describe, expect, it } from 'vitest';
import { quotaKeys, secondsUntilUtcMidnight, reserve, release, remaining } from '../src/quota.js';
import { createClient } from 'redis';

describe('daily quota keys', () => {
  it('scopes installation, IP and global counts to one UTC day', () => {
    expect(quotaKeys('install', 'ip', new Date('2026-01-01T23:59:00Z'))).toEqual(['quota:2026-01-01:install:install', 'quota:2026-01-01:ip:ip', 'quota:2026-01-01:global']);
    expect(secondsUntilUtcMidnight(new Date('2026-01-01T23:59:00Z'))).toBe(60);
  });
  it('limits concurrent reservations and restores credit after failure', async () => {
    const counts = new Map<string, number>();
    const fake = {
      eval: async (_script: string, options: { keys: string[]; arguments: string[] }) => {
        if (options.arguments.length === 0) { options.keys.forEach((key) => counts.set(key, Math.max(0, (counts.get(key) ?? 0) - 1))); return 1; }
        const blocked = options.keys.findIndex((key, index) => (counts.get(key) ?? 0) >= Number(options.arguments[index]));
        if (blocked >= 0) return blocked + 1;
        options.keys.forEach((key) => counts.set(key, (counts.get(key) ?? 0) + 1)); return 0;
      },
      mGet: async (keys: string[]) => keys.map((key) => String(counts.get(key) ?? 0)),
    } as unknown as ReturnType<typeof createClient>;
    const keys = quotaKeys('one', '1.2.3.4');
    const limits = { installation: 2, ip: 3, global: 4 };
    expect(await Promise.all(Array.from({ length: 5 }, () => reserve(fake, keys, limits, 60)))).toEqual([0, 0, 1, 1, 1]);
    expect(await remaining(fake, keys, limits)).toBe(0);
    await release(fake, keys);
    expect(await remaining(fake, keys, limits)).toBe(1);
  });
});
