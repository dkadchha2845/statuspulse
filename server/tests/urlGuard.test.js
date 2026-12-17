import { describe, expect, it, vi } from 'vitest';
import { loginAsNewUser } from './helpers.js';
import { getBlockedReason, isPrivateAddress } from '../src/services/urlGuard.js';

// The other test files allow private targets (to check a local test server).
// Here we turn the protection on, as it is in production.
vi.mock('../src/config/env.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, env: { ...actual.env, ALLOW_PRIVATE_TARGETS: false } };
});

describe('isPrivateAddress', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.1.10',
    '169.254.169.254',
    '0.0.0.0',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
  ])('blocks %s', (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each(['8.8.8.8', '93.184.216.34', '2606:4700:4700::1111'])('allows public %s', (address) => {
    expect(isPrivateAddress(address)).toBe(false);
  });
});

describe('getBlockedReason', () => {
  it('blocks private IPs and localhost names', async () => {
    expect(await getBlockedReason('http://127.0.0.1:27017')).toMatch(/cannot be monitored/);
    expect(await getBlockedReason('http://[::1]:8080/')).toMatch(/cannot be monitored/);
    expect(await getBlockedReason('http://localhost:3000')).toMatch(/cannot be monitored/);
  });

  it('allows public IP addresses', async () => {
    expect(await getBlockedReason('https://8.8.8.8/')).toBeNull();
  });
});

describe('POST /api/monitors with SSRF protection on', () => {
  it('rejects a URL pointing at the cloud metadata address', async () => {
    const { agent } = await loginAsNewUser();

    const res = await agent
      .post('/api/monitors')
      .send({ name: 'Metadata', url: 'http://169.254.169.254/latest/meta-data' });

    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({ field: 'url' });
  });
});
