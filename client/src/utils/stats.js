const DAY_MS = 86_400_000;

/** Same ranges as the server (see server/src/services/stats.service.js). */
export const RANGE_DURATION_MS = {
  '24h': DAY_MS,
  '7d': 7 * DAY_MS,
  '30d': 30 * DAY_MS,
};

/**
 * The stats API only returns time buckets that contain checks. This lays them
 * out on the full time range so that periods without checks (monitor paused,
 * server asleep) show up as empty slots instead of silently disappearing.
 *
 * Buckets are aligned the same way MongoDB's $dateTrunc aligns them (multiples
 * of the bucket size since the Unix epoch), so server times match slot times.
 *
 * Returns { windowStart, windowEnd, slots: [{ time, point | null }] }.
 */
export function buildTimeline(series, { range, bucketMinutes }, now = Date.now()) {
  const bucketMs = bucketMinutes * 60_000;
  const windowStart = now - RANGE_DURATION_MS[range];
  const firstSlot = Math.floor(windowStart / bucketMs) * bucketMs;
  const lastSlot = Math.floor(now / bucketMs) * bucketMs;

  const pointsByTime = new Map(series.map((point) => [new Date(point.time).getTime(), point]));
  const slots = [];
  for (let time = firstSlot; time <= lastSlot; time += bucketMs) {
    slots.push({ time, point: pointsByTime.get(time) ?? null });
  }

  return { windowStart, windowEnd: now, slots };
}
