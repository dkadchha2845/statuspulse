import { Incident } from '../models/Incident.js';

export function openIncident(monitor, cause, startedAt = new Date()) {
  return Incident.create({ monitor: monitor._id, owner: monitor.owner, startedAt, cause });
}

/** Closes the monitor's ongoing incident, if there is one, and records its duration. */
export async function resolveOpenIncident(monitorId, resolvedAt = new Date()) {
  const incident = await Incident.findOne({ monitor: monitorId, resolvedAt: null });
  if (!incident) return null;

  incident.resolvedAt = resolvedAt;
  incident.durationMs = resolvedAt.getTime() - incident.startedAt.getTime();
  await incident.save();
  return incident;
}

/**
 * The user's incidents, newest first. Cursor pagination: pass the last item's
 * `startedAt` as `before` to get the next page.
 */
export async function listIncidents(ownerId, { status = 'all', monitorId, limit, before }) {
  const filter = { owner: ownerId };
  if (status === 'open') filter.resolvedAt = null;
  if (status === 'resolved') filter.resolvedAt = { $ne: null };
  if (monitorId) filter.monitor = monitorId;
  if (before) filter.startedAt = { $lt: before };

  // Fetch one extra row to know whether another page exists.
  const rows = await Incident.find(filter)
    .sort({ startedAt: -1 })
    .limit(limit + 1)
    .populate('monitor', 'name url');

  const page = rows.slice(0, limit);
  return {
    // Skip incidents whose monitor was deleted (its cleanup may still be running).
    items: page.filter((incident) => incident.monitor),
    nextCursor: rows.length > limit ? page.at(-1).startedAt : null,
  };
}
