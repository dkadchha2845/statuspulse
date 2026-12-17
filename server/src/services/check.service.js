import { Monitor } from '../models/Monitor.js';
import { Check } from '../models/Check.js';
import { ApiError } from '../utils/ApiError.js';
import { FAILURE_THRESHOLD, MONITOR_STATUS } from '../constants/monitor.js';
import { performHttpCheck } from './httpCheck.js';
import { openIncident, resolveOpenIncident } from './incident.service.js';
import { findOwnedMonitor } from './monitor.service.js';

const { UP, DOWN } = MONITOR_STATUS;
const AFTER = { returnDocument: 'after' };

/**
 * Applies one check result to its monitor (the status state machine):
 *
 *   success                     → status up, failure counter reset;
 *                                 if it was down, close the open incident
 *   failure                     → failure counter + 1
 *   FAILURE_THRESHOLD failures  → status down, open an incident
 *
 * Every update is *conditional*: it only applies while the monitor still exists,
 * is active and has the same URL. A check that finishes after the monitor was
 * deleted, paused or edited is discarded (returns null).
 *
 * The status changes (down → up, * → down) are compare-and-set updates: the
 * current status is part of the query, and MongoDB updates one document
 * atomically. If two checks of the same monitor finish at the same moment, only
 * one of them can win the change — so an incident is never opened or closed twice.
 */
export async function recordCheckResult(monitor, result) {
  const stillValid = { _id: monitor._id, isActive: true, url: monitor.url };
  const lastResult = {
    lastCheckedAt: result.checkedAt,
    lastResponseTimeMs: result.responseTimeMs,
    lastStatusCode: result.statusCode,
    lastError: result.error,
  };

  let updated;
  let recovered = false;

  if (result.ok) {
    const success = { $set: { ...lastResult, status: UP, consecutiveFailures: 0 } };
    updated = await Monitor.findOneAndUpdate({ ...stillValid, status: DOWN }, success, AFTER);
    recovered = Boolean(updated);
    updated ??= await Monitor.findOneAndUpdate(stillValid, success, AFTER);
  } else {
    updated = await Monitor.findOneAndUpdate(
      stillValid,
      { $set: lastResult, $inc: { consecutiveFailures: 1 } },
      AFTER,
    );
  }

  if (!updated) return null; // deleted, paused or edited while the check was running

  const check = await Check.create({ monitor: monitor._id, ...result });

  if (recovered) {
    await resolveOpenIncident(monitor._id, result.checkedAt);
  }

  if (!result.ok && updated.consecutiveFailures >= FAILURE_THRESHOLD && updated.status !== DOWN) {
    const wentDown = await Monitor.findOneAndUpdate(
      { ...stillValid, status: { $ne: DOWN } },
      { $set: { status: DOWN } },
      AFTER,
    );
    if (wentDown) {
      updated = wentDown;
      await openIncident(wentDown, result.error, result.checkedAt);
    }
  }

  return { monitor: updated, check };
}

/** Checks a monitor and records the result. Used by the scheduler. */
export async function runCheck(monitor) {
  const result = await performHttpCheck(monitor);
  return recordCheckResult(monitor, result);
}

/** "Check now" button: runs a check immediately for one of the user's monitors. */
export async function runCheckNow(ownerId, monitorId) {
  const monitor = await findOwnedMonitor(ownerId, monitorId);
  if (!monitor.isActive) {
    throw ApiError.conflict('Resume this monitor to run a check', 'MONITOR_PAUSED');
  }

  const recorded = await runCheck(monitor);
  if (!recorded) {
    throw ApiError.conflict('The monitor changed while it was being checked. Try again.');
  }
  return recorded;
}
