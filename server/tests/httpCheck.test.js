import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { performHttpCheck, isExpectedStatus } from '../src/services/httpCheck.js';
import { closedPortUrl, startTargetServer } from './targetServer.js';

let target;
beforeAll(async () => {
  target = await startTargetServer();
});
afterAll(() => target.close());

const check = (path, overrides = {}) =>
  performHttpCheck({
    url: target.url(path),
    method: 'GET',
    timeoutMs: 2000,
    expectedStatus: null,
    ...overrides,
  });

describe('isExpectedStatus', () => {
  it('treats 2xx and 3xx as up when no status is expected', () => {
    expect(isExpectedStatus(200, null)).toBe(true);
    expect(isExpectedStatus(302, null)).toBe(true);
    expect(isExpectedStatus(404, null)).toBe(false);
    expect(isExpectedStatus(500, null)).toBe(false);
  });

  it('requires an exact match when a status is expected', () => {
    expect(isExpectedStatus(404, 404)).toBe(true);
    expect(isExpectedStatus(200, 404)).toBe(false);
  });
});

describe('performHttpCheck', () => {
  it('records a successful check with status and response time', async () => {
    const result = await check('/ok');

    expect(result).toMatchObject({ ok: true, statusCode: 200, error: null });
    expect(result.responseTimeMs).toBeGreaterThanOrEqual(0);
    expect(result.checkedAt).toBeInstanceOf(Date);
  });

  it('marks a 5xx response as down', async () => {
    const result = await check('/down');

    expect(result).toMatchObject({ ok: false, statusCode: 503, error: 'HTTP 503' });
  });

  it('uses the expected status when one is set', async () => {
    expect(await check('/missing', { expectedStatus: 404 })).toMatchObject({ ok: true });
    expect(await check('/ok', { expectedStatus: 404 })).toMatchObject({
      ok: false,
      error: 'Expected HTTP 404, got 200',
    });
  });

  it('does not follow redirects (a 301 counts as up)', async () => {
    const before = target.requests.length;
    const result = await check('/redirect');

    expect(result).toMatchObject({ ok: true, statusCode: 301 });
    expect(target.requests.length - before).toBe(1); // /ok was never requested
  });

  it('times out slow responses', async () => {
    const result = await check('/slow?ms=500', { timeoutMs: 100 });

    expect(result).toMatchObject({ ok: false, statusCode: null, error: 'Timeout after 100 ms' });
    expect(result.responseTimeMs).toBeLessThan(450);
  });

  it('reports a refused connection', async () => {
    const result = await performHttpCheck({
      url: await closedPortUrl(),
      method: 'GET',
      timeoutMs: 2000,
      expectedStatus: null,
    });

    expect(result).toMatchObject({ ok: false, statusCode: null, error: 'Connection refused' });
  });

  it('explains ports that fetch refuses to use', async () => {
    const result = await performHttpCheck({
      url: 'http://127.0.0.1:1/',
      method: 'GET',
      timeoutMs: 2000,
      expectedStatus: null,
    });

    expect(result.error).toBe('This port is blocked for HTTP checks');
  });

  it('sends the configured method', async () => {
    await check('/ok', { method: 'HEAD' });

    expect(target.requests.at(-1)).toEqual({ method: 'HEAD', path: '/ok' });
  });
});
