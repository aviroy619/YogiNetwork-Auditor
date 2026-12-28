import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const forbidden = /^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.test)$/i;
const sensitive = /(?:^|[/?#&])(login|signin|account|admin|checkout|cart|session|token|auth|password|private)(?:[/?#=&]|$)/i;

export function isPublicIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    return a !== undefined && b !== undefined && a > 0 && a < 224 &&
      a !== 10 && a !== 127 && !(a === 169 && b === 254) && !(a === 172 && b >= 16 && b <= 31) &&
      !(a === 192 && b === 168) && !(a === 100 && b >= 64 && b <= 127) && !(a === 192 && b === 0) &&
      !(a === 192 && b === 88) && !(a === 198 && (b === 18 || b === 19 || (b === 51 && parts[2] === 100))) && !(a === 203 && b === 0 && parts[2] === 113);
  }
  if (isIP(ip) === 6) {
    const value = ip.toLowerCase();
    return value !== '::1' && value !== '::' && !value.startsWith('fe80:') && !value.startsWith('fc') && !value.startsWith('fd') && !value.startsWith('ff') && !value.startsWith('2001:db8:') && !value.startsWith('::ffff:');
  }
  return false;
}

export async function normalizePublicUrl(raw: string): Promise<string> {
  if (raw.length > 2048) throw new Error('URL is too long.');
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error('Invalid URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port && !['80', '443'].includes(url.port)) throw new Error('Only public HTTP or HTTPS URLs are accepted.');
  if (url.search || url.hash || sensitive.test(url.pathname) || forbidden.test(url.hostname)) throw new Error('URLs with query strings, fragments, or sensitive paths are not accepted.');
  if (isIP(url.hostname)) {
    if (!isPublicIp(url.hostname)) throw new Error('Private network URLs are not accepted.');
  } else {
    if (!url.hostname.includes('.')) throw new Error('A public hostname is required.');
    const addresses = await Promise.race([
      lookup(url.hostname, { all: true, verbatim: true }),
      new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('Hostname lookup timed out.')), 5000)),
    ]);
    if (addresses.length === 0 || addresses.some(({ address }) => !isPublicIp(address))) throw new Error('Hostname resolves to a private or reserved address.');
  }
  url.hash = ''; url.search = '';
  return url.toString();
}
