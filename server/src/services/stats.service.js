import { Check } from '../models/Check.js';

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** Percentage with 2 decimals, or null when there is no data. */
export function toPercent(part, total) {
  return total > 0 ? Math.round((part / total) * 10_000) / 100 : null;
}

/**
 * Uptime % and average response time since `since` for many monitors in ONE
 * aggregation (instead of one query per monitor). Returns Map<monitorId, stats>.
 */
export async function getUptimeSummaries(monitorIds, since) {
  if (monitorIds.length === 0) return new Map();

  const rows = await Check.aggregate([
    { $match: { monitor: { $in: monitorIds }, checkedAt: { $gte: since } } },
    {
      $group: {
        _id: '$monitor',
        total: { $sum: 1 },
        ok: { $sum: { $cond: ['$ok', 1, 0] } },
        // Average over successful checks only ($avg ignores nulls).
        avgResponseMs: { $avg: { $cond: ['$ok', '$responseTimeMs', null] } },
      },
    },
  ]);

  return new Map(
    rows.map((row) => [
      row._id.toString(),
      {
        totalChecks: row.total,
        uptime: toPercent(row.ok, row.total),
        avgResponseMs: row.avgResponseMs === null ? null : Math.round(row.avgResponseMs),
      },
    ]),
  );
}
