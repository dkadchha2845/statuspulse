import net from 'node:net';
import { lookup } from 'node:dns/promises';
import { env } from '../config/env.js';

/**
 * SSRF protection. The checker makes HTTP requests *from our server* to URLs
 * that users type in. Without this, someone could add `http://127.0.0.1:27017`
 * or `http://169.254.169.254/` (cloud metadata) and use StatusPulse to probe the
 * server's private network. We block addresses that are not on the public internet.
 */
const blockList = new net.BlockList();
[
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local (cloud metadata lives here)
  ['172.16.0.0', 12], // private
  ['192.168.0.0', 16], // private
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved
].forEach(([address, prefix]) => blockList.addSubnet(address, prefix, 'ipv4'));
[
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['fc00::', 7], // unique local (private)
  ['fe80::', 10], // link-local
].forEach(([address, prefix]) => blockList.addSubnet(address, prefix, 'ipv6'));

export function isPrivateAddress(address) {
  // IPv4 written as IPv6, e.g. ::ffff:127.0.0.1 → check it as IPv4.
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return blockList.check(mapped[1], 'ipv4');
  return blockList.check(address, net.isIPv6(address) ? 'ipv6' : 'ipv4');
}

/**
 * Returns an error message if the URL's host is (or resolves to) a private
 * address, otherwise null. A host that does not resolve is allowed here — the
 * check itself will then fail with a DNS error, which is the useful outcome.
 */
export async function getBlockedReason(url) {
  if (env.ALLOW_PRIVATE_TARGETS) return null;

  const host = new URL(url).hostname.replace(/^\[|\]$/g, ''); // strip IPv6 brackets
  let addresses;
  if (net.isIP(host)) {
    addresses = [host];
  } else {
    try {
      addresses = (await lookup(host, { all: true })).map((entry) => entry.address);
    } catch {
      return null;
    }
  }

  return addresses.some(isPrivateAddress)
    ? 'Private, local and internal network addresses cannot be monitored'
    : null;
}
