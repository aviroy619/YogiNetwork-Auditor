import { isIP } from 'node:net';

/** Trust only one normalized address supplied by the directly connected, explicitly allowed Caddy. */
export function clientIp(socketIp: string, forwarded: string | string[] | undefined, trustedProxyIps: string): string {
  const peer = socketIp.startsWith('::ffff:') && isIP(socketIp.slice(7)) === 4 ? socketIp.slice(7) : socketIp;
  if (!trustedProxyIps.split(',').some((ip) => ip.trim() !== '' && ip.trim() === peer)) return socketIp;
  if (typeof forwarded !== 'string' || forwarded.length > 45 || isIP(forwarded) === 0) return socketIp;
  return forwarded;
}
