import { FAILURE_THRESHOLD, MONITOR_STATUS } from '../src/constants/monitor.js';

/**
 * Demo data for `npm run seed`: a demo account and monitors with generated
 * history (the history is made up, not real measurements). Kept free of database
 * code so the generator can be unit-tested.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const DEMO_USER = Object.freeze({
  name: 'Demo User',
  email: 'demo@example.com',
  password: 'demo-password',
});

// Outages are described as "started `ago` before now and lasted `lasting`".
export const DEMO_MONITORS = [
  {
    name: 'Company website',
    url: 'https://example.com',
    intervalMinutes: 5,
    historyDays: 30,
    typicalMs: 140,
    outages: [
      { ago: 9 * DAY + 3 * HOUR, lasting: 25 * MINUTE, statusCode: 503, error: 'HTTP 503' },
    ],
  },
  {
    name: 'GitHub API',
    url: 'https://api.github.com',
    intervalMinutes: 5,
    expectedStatus: 200,
    historyDays: 14,
    typicalMs: 280,
    outages: [
      {
        ago: 3 * DAY + 7 * HOUR,
        lasting: 15 * MINUTE,
        statusCode: null,
        error: 'Timeout after 10000 ms',
        responseTimeMs: 10_000,
      },
    ],
  },
  {
    // The .invalid domain never resolves, so real checks keep failing after seeding too.
    name: 'Checkout API',
    url: 'https://checkout.statuspulse-demo.invalid/health',
    intervalMinutes: 5,
    historyDays: 10,
    typicalMs: 210,
    outages: [
      { ago: 5 * DAY + 2 * HOUR, lasting: 20 * MINUTE, statusCode: 502, error: 'HTTP 502' },
      {
        ago: 47 * MINUTE,
        lasting: Infinity, // still down: the incident is ongoing
        statusCode: null,
        error: 'DNS lookup failed',
        responseTimeMs: 24,
      },
    ],
  },
  {
    name: 'Status page JSON',
    url: 'https://www.githubstatus.com/api/v2/status.json',
    method: 'HEAD',
    intervalMinutes: 15,
    expectedStatus: 200,
    historyDays: 30,
    typicalMs: 95,
    outages: [
      {
        ago: 18 * DAY + 5 * HOUR,
        lasting: 45 * MINUTE,
        statusCode: null,
        error: 'Connection reset',
        responseTimeMs: 60,
      },
    ],
  },
  {
    name: 'Docs site',
    url: 'https://developer.mozilla.org',
    intervalMinutes: 1,
    historyDays: 2,
    typicalMs: 360,
    outages: [],
  },
  {
    name: 'Legacy landing page',
    url: 'https://example.org',
    intervalMinutes: 10,
    historyDays: 20,
    pausedAgo: 2 * DAY,
    typicalMs: 150,
    outages: [],
  },
];

/** Small seeded random number generator (mulberry32), so every seed run looks alike. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A plausible response time: each day a slightly different level, a little slower
 * during the day, some noise and rare spikes.
 */
function responseTimeAt(typicalMs, time, random) {
  const hour = new Date(time).getUTCHours();
  const day = Math.floor(time / DAY);
  const dayLevel = 0.85 + 0.3 * createRandom(day)();
  const daily = dayLevel * (1 + 0.1 * Math.sin(((hour - 9) / 24) * 2 * Math.PI));
  const noise = 0.75 + random() * 0.5;
  const spike = random() < 0.015 ? 2 + random() * 2 : 1;
  return Math.round(typicalMs * daily * noise * spike);
}

/**
 * Generates one monitor's check history and replays it through the same status
 * rules as server/src/services/check.service.js (FAILURE_THRESHOLD failures in a
 * row → down + incident; a success → up + incident closed), so the seeded
 * incidents and current status always agree with the checks.
 */
export function generateHistory(config, now, random) {
  const intervalMs = config.intervalMinutes * MINUTE;
  const end = config.pausedAgo ? now - config.pausedAgo : now;

  const checks = [];
  for (let time = now - config.historyDays * DAY; time <= end; time += intervalMs) {
    const outage = config.outages.find(
      ({ ago, lasting }) => time >= now - ago && time < now - ago + lasting,
    );
    checks.push({
      checkedAt: new Date(time),
      ok: !outage,
      statusCode: outage ? outage.statusCode : 200,
      responseTimeMs: outage?.responseTimeMs ?? responseTimeAt(config.typicalMs, time, random),
      error: outage ? outage.error : null,
    });
  }

  let status = MONITOR_STATUS.PENDING;
  let consecutiveFailures = 0;
  let openIncident = null;
  const incidents = [];

  const resolve = (at) => {
    openIncident.resolvedAt = at;
    openIncident.durationMs = at.getTime() - openIncident.startedAt.getTime();
    openIncident = null;
  };

  for (const check of checks) {
    if (check.ok) {
      if (openIncident) resolve(check.checkedAt);
      status = MONITOR_STATUS.UP;
      consecutiveFailures = 0;
    } else {
      consecutiveFailures += 1;
      if (consecutiveFailures >= FAILURE_THRESHOLD && status !== MONITOR_STATUS.DOWN) {
        status = MONITOR_STATUS.DOWN;
        openIncident = {
          startedAt: check.checkedAt,
          resolvedAt: null,
          cause: check.error,
          durationMs: null,
        };
        incidents.push(openIncident);
      }
    }
  }
  // Pausing a monitor closes its open incident (see pauseMonitor).
  if (config.pausedAgo && openIncident) resolve(new Date(end));

  const last = checks.at(-1);
  return {
    checks,
    incidents,
    state: {
      status,
      consecutiveFailures,
      lastCheckedAt: last?.checkedAt ?? null,
      lastResponseTimeMs: last?.responseTimeMs ?? null,
      lastStatusCode: last?.statusCode ?? null,
      lastError: last?.error ?? null,
    },
  };
}
