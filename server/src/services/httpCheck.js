import { getBlockedReason } from './urlGuard.js';

const USER_AGENT = 'StatusPulse/1.0 (+uptime monitor)';

/** Turns low-level network errors into short messages a user understands. */
export function describeNetworkError(err, timeoutMs) {
  if (err.name === 'TimeoutError') return `Timeout after ${timeoutMs} ms`;
  // fetch refuses ports on the WHATWG "bad ports" list (e.g. 1, 25, 6000).
  if (err.cause?.message === 'bad port') return 'This port is blocked for HTTP checks';

  const code = err.cause?.code ?? err.code;
  switch (code) {
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return 'DNS lookup failed';
    case 'ECONNREFUSED':
      return 'Connection refused';
    case 'ECONNRESET':
      return 'Connection reset';
    case 'EHOSTUNREACH':
    case 'ENETUNREACH':
      return 'Host unreachable';
    default:
      if (/CERT|SSL|TLS/i.test(code ?? '')) return `TLS/SSL error (${code})`;
      return err.cause?.message ?? err.message ?? 'Request failed';
  }
}

/** Up = the expected status if one is set, otherwise any 2xx or 3xx. */
export function isExpectedStatus(statusCode, expectedStatus) {
  if (expectedStatus) return statusCode === expectedStatus;
  return statusCode >= 200 && statusCode < 400;
}

/**
 * Sends one HTTP request for a monitor and measures it. Never throws: every
 * outcome (success, wrong status, timeout, DNS failure…) becomes a result object.
 *
 * Response time = time until the response headers arrive.
 * Redirects are NOT followed: a 3xx counts as up, and a redirect cannot send the
 * checker to a private address.
 */
export async function performHttpCheck({ url, method, timeoutMs, expectedStatus }) {
  const checkedAt = new Date();

  const blockedReason = await getBlockedReason(url);
  if (blockedReason) {
    return { ok: false, statusCode: null, responseTimeMs: 0, error: blockedReason, checkedAt };
  }

  const startedAt = performance.now();
  try {
    const response = await fetch(url, {
      method,
      redirect: 'manual',
      cache: 'no-store',
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const responseTimeMs = Math.round(performance.now() - startedAt);

    // We only need the status code; don't download a possibly large page.
    await response.body?.cancel();

    const ok = isExpectedStatus(response.status, expectedStatus);
    let error = null;
    if (!ok) {
      error = expectedStatus
        ? `Expected HTTP ${expectedStatus}, got ${response.status}`
        : `HTTP ${response.status}`;
    }
    return { ok, statusCode: response.status, responseTimeMs, error, checkedAt };
  } catch (err) {
    return {
      ok: false,
      statusCode: null,
      responseTimeMs: Math.round(performance.now() - startedAt),
      error: describeNetworkError(err, timeoutMs),
      checkedAt,
    };
  }
}
