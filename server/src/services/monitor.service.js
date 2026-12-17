import { Monitor } from '../models/Monitor.js';
import { Check } from '../models/Check.js';
import { Incident } from '../models/Incident.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';
import { MONITOR_STATUS } from '../constants/monitor.js';
import { getBlockedReason } from './urlGuard.js';
import { resolveOpenIncident } from './incident.service.js';
import { DAY_MS, getUptimeSummaries } from './stats.service.js';

const DUPLICATE_KEY_ERROR = 11000;

// Changing any of these means old results no longer describe the monitor.
const FIELDS_THAT_RESET_STATE = ['url', 'method', 'timeoutMs', 'expectedStatus'];

const FRESH_STATE = {
  status: MONITOR_STATUS.PENDING,
  consecutiveFailures: 0,
  lastResponseTimeMs: null,
  lastStatusCode: null,
  lastError: null,
};

function monitorLimitError() {
  return ApiError.forbidden(
    `You can have at most ${env.MAX_MONITORS_PER_USER} monitors. Delete one to add another.`,
    'MONITOR_LIMIT_REACHED',
  );
}

/**
 * The lowest free slot in the owner's monitor limit, or null if the limit is reached.
 * Monitors created before slots existed have none but still count, so they use up
 * places at the top of the range.
 */
async function findFreeSlot(ownerId) {
  const [usedSlots, withoutSlot] = await Promise.all([
    Monitor.distinct('slot', { owner: ownerId }),
    Monitor.countDocuments({ owner: ownerId, slot: { $exists: false } }),
  ]);
  const used = new Set(usedSlots);
  for (let slot = 0; slot < env.MAX_MONITORS_PER_USER - withoutSlot; slot += 1) {
    if (!used.has(slot)) return slot;
  }
  return null;
}

/**
 * Saves a new monitor in a free slot. Two requests at the same moment can pick the
 * same slot: the unique (owner, slot) index then rejects one insert, and that
 * request looks for another free slot. Each rejection means another monitor just
 * took a slot, so this ends within MAX_MONITORS_PER_USER retries, unless monitors
 * are being deleted at the same time.
 */
async function insertInFreeSlot(ownerId, fields) {
  for (let attempt = 0; attempt <= env.MAX_MONITORS_PER_USER; attempt += 1) {
    const slot = await findFreeSlot(ownerId);
    if (slot === null) throw monitorLimitError();
    try {
      return await Monitor.create({ ...fields, owner: ownerId, slot });
    } catch (error) {
      if (error.code !== DUPLICATE_KEY_ERROR) throw error;
    }
  }
  throw ApiError.conflict('Too many monitors are being added at once. Please try again.');
}

async function assertUrlAllowed(url) {
  const reason = await getBlockedReason(url);
  if (reason)
    throw ApiError.badRequest('This URL cannot be monitored', [{ field: 'url', message: reason }]);
}

/**
 * Loads a monitor only if it belongs to the user. Someone else's monitor gives
 * the same 404 as a missing one, so ids of other users' monitors are not revealed.
 */
export async function findOwnedMonitor(ownerId, monitorId) {
  const monitor = await Monitor.findOne({ _id: monitorId, owner: ownerId });
  if (!monitor) throw ApiError.notFound('Monitor not found');
  return monitor;
}

export async function listMonitors(ownerId) {
  const monitors = await Monitor.find({ owner: ownerId }).sort({ createdAt: -1 });
  const stats = await getUptimeSummaries(
    monitors.map((monitor) => monitor._id),
    new Date(Date.now() - DAY_MS),
  );

  return monitors.map((monitor) => {
    const monitorStats = stats.get(monitor.id);
    return {
      ...monitor.toJSON(),
      uptime24h: monitorStats?.uptime ?? null,
      avgResponseMs24h: monitorStats?.avgResponseMs ?? null,
    };
  });
}

export async function createMonitor(ownerId, data) {
  // Quick check first, so a full account gets the limit error without a DNS lookup.
  if ((await findFreeSlot(ownerId)) === null) throw monitorLimitError();
  await assertUrlAllowed(data.url);

  // nextCheckAt = now → the scheduler checks it on its next tick.
  return insertInFreeSlot(ownerId, { ...data, nextCheckAt: new Date() });
}

export async function updateMonitor(ownerId, monitorId, changes) {
  const monitor = await findOwnedMonitor(ownerId, monitorId);

  if (changes.url && changes.url !== monitor.url) await assertUrlAllowed(changes.url);

  const resetState = FIELDS_THAT_RESET_STATE.some(
    (field) => field in changes && changes[field] !== monitor[field],
  );
  const intervalChanged =
    'intervalMinutes' in changes && changes.intervalMinutes !== monitor.intervalMinutes;

  monitor.set(changes);
  if (resetState) monitor.set(FRESH_STATE);
  if (resetState || intervalChanged) monitor.nextCheckAt = new Date();
  await monitor.save();

  if (resetState) await resolveOpenIncident(monitor._id);
  return monitor;
}

export async function deleteMonitor(ownerId, monitorId) {
  const monitor = await Monitor.findOneAndDelete({ _id: monitorId, owner: ownerId });
  if (!monitor) throw ApiError.notFound('Monitor not found');

  // Remove its history too. The monitor is deleted first so a check finishing
  // right now cannot write new results (the checker only saves for existing monitors).
  await Promise.all([
    Check.deleteMany({ monitor: monitor._id }),
    Incident.deleteMany({ monitor: monitor._id }),
  ]);
}

/** Stops checks and closes any open incident (a paused monitor is not "down"). */
export async function pauseMonitor(ownerId, monitorId) {
  const monitor = await findOwnedMonitor(ownerId, monitorId);
  if (!monitor.isActive) return monitor;

  monitor.isActive = false;
  await monitor.save();
  await resolveOpenIncident(monitor._id);
  return monitor;
}

/** Restarts checks from a clean state; checked on the next scheduler tick. */
export async function resumeMonitor(ownerId, monitorId) {
  const monitor = await findOwnedMonitor(ownerId, monitorId);
  if (monitor.isActive) return monitor;

  monitor.set({ ...FRESH_STATE, isActive: true, nextCheckAt: new Date() });
  await monitor.save();
  return monitor;
}
