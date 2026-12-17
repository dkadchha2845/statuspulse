import { Check } from '../models/Check.js';

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** Percentage with 2 decimals, or null when there is no data. */
export function toPercent(part, total) {
  return total > 0 ? Math.round((part / total) * 10_000) / 100 : null;
}

// Chart bucket size per range, chosen to give roughly 100 points per chart.
export const STATS_RANGES = {
  '24h': { durationMs: DAY_MS, bucketMinutes: 15 },
  '7d': { durationMs: 7 * DAY_MS, bucketMinutes: 120 },
  '30d': { durationMs: 30 * DAY_MS, bucketMinutes: 360 },
};

// Shared $group fields: number of checks, successful checks, average response time.
const checkTotals = {
  checks: { $sum: 1 },
  ok: { $sum: { $cond: ['$ok', 1, 0] } },
  // Average over successful checks only ($avg ignores nulls).
  avgResponseMs: { $avg: { $cond: ['$ok', '$responseTimeMs', null] } },
};

const roundOrNull = (value) => (value === null ? null : Math.round(value));

/**
 * Uptime summary plus a time series for the response-time chart, for one monitor
 * and one range. `$facet` runs both pipelines over the same matched checks in a
 * single query; `$dateTrunc` groups checks into fixed-size time buckets.
 */
export async function getMonitorStats(monitorId, range) {
  const { durationMs, bucketMinutes } = STATS_RANGES[range];
  const since = new Date(Date.now() - durationMs);

  const [result] = await Check.aggregate([
    { $match: { monitor: monitorId, checkedAt: { $gte: since } } },
    {
      $facet: {
        summary: [{ $group: { _id: null, ...checkTotals } }],
        series: [
          {
            $group: {
              _id: {
                $dateTrunc: { date: '$checkedAt', unit: 'minute', binSize: bucketMinutes },
              },
              ...checkTotals,
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);

  const summary = result.summary[0] ?? { checks: 0, ok: 0, avgResponseMs: null };
  return {
    range,
    bucketMinutes,
    uptime: toPercent(summary.ok, summary.checks),
    avgResponseMs: roundOrNull(summary.avgResponseMs),
    totalChecks: summary.checks,
    failedChecks: summary.checks - summary.ok,
    series: result.series.map((bucket) => ({
      time: bucket._id,
      checks: bucket.checks,
      uptime: toPercent(bucket.ok, bucket.checks),
      avgResponseMs: roundOrNull(bucket.avgResponseMs),
    })),
  };
}

/** Newest checks first, with cursor pagination on checkedAt. */
export async function listChecks(monitorId, { limit, before }) {
  const filter = { monitor: monitorId };
  if (before) filter.checkedAt = { $lt: before };

  const rows = await Check.find(filter)
    .sort({ checkedAt: -1 })
    .limit(limit + 1);
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? items.at(-1).checkedAt : null };
}

/**
 * Uptime % and average response time since `since` for many monitors in ONE
 * aggregation (instead of one query per monitor). Returns Map<monitorId, stats>.
 */
export async function getUptimeSummaries(monitorIds, since) {
  if (monitorIds.length === 0) return new Map();

  const rows = await Check.aggregate([
    { $match: { monitor: { $in: monitorIds }, checkedAt: { $gte: since } } },
    { $group: { _id: '$monitor', ...checkTotals } },
  ]);

  return new Map(
    rows.map((row) => [
      row._id.toString(),
      {
        totalChecks: row.checks,
        uptime: toPercent(row.ok, row.checks),
        avgResponseMs: roundOrNull(row.avgResponseMs),
      },
    ]),
  );
}
