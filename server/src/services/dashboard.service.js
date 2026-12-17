import { Monitor } from '../models/Monitor.js';
import { Check } from '../models/Check.js';
import { Incident } from '../models/Incident.js';
import { DAY_MS, toPercent } from './stats.service.js';

export async function getDashboardSummary(userId) {
  const monitors = await Monitor.find({ owner: userId });

  const monitorCounts = { total: monitors.length, up: 0, down: 0, pending: 0, paused: 0 };
  for (const m of monitors) {
    if (!m.isActive) {
      monitorCounts.paused++;
    } else {
      monitorCounts[m.status]++;
    }
  }

  const openIncidents = await Incident.countDocuments({ owner: userId, resolvedAt: null });

  const monitorIds = monitors.map((m) => m._id);
  let uptime24h = null;
  let avgResponseMs24h = null;

  if (monitorIds.length > 0) {
    const since = new Date(Date.now() - DAY_MS);
    const [agg] = await Check.aggregate([
      { $match: { monitor: { $in: monitorIds }, checkedAt: { $gte: since } } },
      {
        $group: {
          _id: null,
          checks: { $sum: 1 },
          ok: { $sum: { $cond: ['$ok', 1, 0] } },
          avgResponseMs: { $avg: { $cond: ['$ok', '$responseTimeMs', null] } },
        },
      },
    ]);

    if (agg) {
      uptime24h = toPercent(agg.ok, agg.checks);
      avgResponseMs24h = agg.avgResponseMs !== null ? Math.round(agg.avgResponseMs) : null;
    }
  }

  return { monitors: monitorCounts, openIncidents, uptime24h, avgResponseMs24h };
}
