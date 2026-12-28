import { describe, expect, it } from 'vitest';
import { clientIp } from '../src/proxy-ip.js';
import { quotaKeys } from '../src/quota.js';

describe('proxy client IP handling', () => {
  it('ignores forwarded headers from untrusted direct peers', () => {
    expect(clientIp('172.20.0.7', '8.8.8.8', '172.20.0.8')).toBe('172.20.0.7');
  });
  it('accepts one valid client IP from the verified internal Caddy address', () => {
    expect(clientIp('172.20.0.7', '8.8.8.8', '172.20.0.7')).toBe('8.8.8.8');
    expect(clientIp('::ffff:172.20.0.7', '8.8.8.8', '172.20.0.7')).toBe('8.8.8.8');
  });
  it('rejects malformed and multi-hop header values', () => {
    expect(clientIp('172.20.0.7', '8.8.8.8, 1.1.1.1', '172.20.0.7')).toBe('172.20.0.7');
    expect(clientIp('172.20.0.7', 'arbitrary-installation', '172.20.0.7')).toBe('172.20.0.7');
  });
  it('keeps different verified client IPs in different daily IP quota buckets', () => {
    const proxy = '172.30.2.30';
    const first = clientIp(proxy, '198.51.100.10', proxy);
    const second = clientIp(proxy, '203.0.113.20', proxy);
    const date = new Date('2026-12-28T00:00:00Z');
    expect(first).not.toBe(second);
    expect(quotaKeys('same-installation', first, date)[1]).not.toBe(quotaKeys('same-installation', second, date)[1]);
  });
});
