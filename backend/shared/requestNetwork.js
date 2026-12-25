import { isIP, SocketAddress } from 'node:net';

function normalizeIp(value) {
  const ip = typeof value === 'string' ? value.trim() : '';
  const family = isIP(ip);
  if (family === 4) return ip;
  if (family !== 6) return null;
  return new SocketAddress({ address: ip, family: 'ipv6' }).address.replace(/^::ffff:/, '');
}

function isLoopback(ip) {
  return ip === '::1' || Boolean(ip?.startsWith('127.'));
}

export function isLoopbackAddress(value) {
  return isLoopback(normalizeIp(value));
}

export function normalizeClientIp(value) {
  const ip = normalizeIp(value);
  return isLoopback(ip) || ip === '0.0.0.0' || ip === '::' ? null : ip;
}

export function readRequestNetwork(req) {
  const { remoteAddress, remoteFamily } = req.socket ?? {};
  const localSocket = Boolean(req.socket && !remoteAddress && !remoteFamily);
  const viaLocalProxy = localSocket || isLoopbackAddress(remoteAddress);
  const realIp = req.get('x-real-ip');
  const forwardedFor = req.get('x-forwarded-for');
  // Hostinger sets X-Real-IP and appends its client to the end of X-Forwarded-For.
  const clientIp = viaLocalProxy
    ? normalizeClientIp(realIp) || normalizeClientIp(forwardedFor?.split(',').at(-1))
    : normalizeClientIp(remoteAddress);
  return { clientIp, viaLocalProxy, hasForwardingHeaders: Boolean(realIp || forwardedFor) };
}
