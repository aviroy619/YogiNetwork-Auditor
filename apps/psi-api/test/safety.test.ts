import { describe, expect, it } from 'vitest';
import { isPublicIp, normalizePublicUrl } from '../src/safety.js';

describe('PageSpeed URL safety', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.16.1.1', '192.168.1.1', '169.254.1.1', '::1', 'fc00::1'])('rejects private IP %s', (ip) => expect(isPublicIp(ip)).toBe(false));
  it('rejects credentials, sensitive query strings and private hosts', async () => {
    await expect(normalizePublicUrl('https://user:pass@example.com/')).rejects.toThrow();
    await expect(normalizePublicUrl('https://example.com/?token=secret')).rejects.toThrow();
    await expect(normalizePublicUrl('http://localhost/')).rejects.toThrow();
    await expect(normalizePublicUrl('http://127.0.0.1/')).rejects.toThrow();
    await expect(normalizePublicUrl('https://example.com/account')).rejects.toThrow();
  });
  it('accepts a public URL without sensitive parameters', async () => {
    await expect(normalizePublicUrl('https://8.8.8.8/products')).resolves.toBe('https://8.8.8.8/products');
  });
});
