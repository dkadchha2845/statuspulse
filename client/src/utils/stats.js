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

/**
 * Axis labels on "round" local times, so the labels are evenly spaced and read
 * naturally: every 4 hours (24h), every midnight (7d) or every 5th midnight (30d).
 */
export function buildTimeTicks(range, [start, end]) {
  const tick = new Date(start);
  tick.setMinutes(0, 0, 0);
  if (range === '24h') {
    while (tick.getTime() < start || tick.getHours() % 4 !== 0) tick.setHours(tick.getHours() + 1);
  } else {
    tick.setHours(0);
    if (tick.getTime() < start) tick.setDate(tick.getDate() + 1);
  }

  const ticks = [];
  while (tick.getTime() <= end) {
    ticks.push(tick.getTime());
    if (range === '24h') tick.setHours(tick.getHours() + 4);
    else tick.setDate(tick.getDate() + (range === '7d' ? 1 : 5));
  }
  return ticks;
}
