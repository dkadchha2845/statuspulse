import { Monitor } from '../models/Monitor.js';
import { env } from '../config/env.js';
import { runCheck } from '../services/check.service.js';
import { forEachWithConcurrency } from '../utils/concurrency.js';

const BATCH_SIZE = 100;

/**
 * One scheduler "tick": finds monitors whose check is due, claims them, and
 * checks them with limited concurrency. Returns how many monitors were checked.
 *
 * Claiming: we move `nextCheckAt` forward by one interval, but only if it still
 * has the value we just read. If another tick (or another server instance)
 * claimed the monitor first, our update matches nothing and we skip it — so the
 * same monitor is never checked twice for the same slot.
 */
export async function runDueChecks({ now = new Date(), concurrency = env.CHECK_CONCURRENCY } = {}) {
  const due = await Monitor.find({ isActive: true, nextCheckAt: { $lte: now } })
    .sort({ nextCheckAt: 1 }) // most overdue first
    .limit(BATCH_SIZE);

  const claimed = [];
  for (const monitor of due) {
    const nextCheckAt = new Date(now.getTime() + monitor.intervalMinutes * 60_000);
    const { modifiedCount } = await Monitor.updateOne(
      { _id: monitor._id, nextCheckAt: monitor.nextCheckAt },
      { $set: { nextCheckAt } },
    );
    if (modifiedCount === 1) claimed.push(monitor);
  }

  await forEachWithConcurrency(claimed, concurrency, async (monitor) => {
    try {
      await runCheck(monitor);
    } catch (err) {
      // One broken monitor must not stop the others.
      console.error(`[scheduler] check failed for monitor ${monitor.id}:`, err.message);
    }
  });

  return claimed.length;
}

/**
 * Starts the background loop. Because the schedule is stored in MongoDB
 * (nextCheckAt), a restart loses nothing: overdue monitors run on the first tick.
 * Returns a function that stops the loop.
 */
export function startScheduler({ tickMs = env.SCHEDULER_TICK_MS } = {}) {
  let running = false;

  async function tick() {
    if (running) return; // previous tick still busy → skip instead of overlapping
    running = true;
    try {
      const count = await runDueChecks();
      if (count > 0) console.log(`[scheduler] checked ${count} monitor(s)`);
    } catch (err) {
      console.error('[scheduler] tick failed:', err.message);
    } finally {
      running = false;
    }
  }

  tick();
  const timer = setInterval(tick, tickMs);
  console.log(`[scheduler] started, tick every ${tickMs / 1000}s`);
  return () => clearInterval(timer);
}
