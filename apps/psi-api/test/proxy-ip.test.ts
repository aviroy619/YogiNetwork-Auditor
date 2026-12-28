import { describe, expect, it } from 'vitest';
import { clientIp } from '../src/proxy-ip.js';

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
});
