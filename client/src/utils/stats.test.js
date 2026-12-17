import { describe, expect, it } from 'vitest';
import { buildTimeline } from './stats.js';

const now = new Date('2026-12-17T12:07:00Z').getTime();

describe('buildTimeline', () => {
  it('creates one slot per bucket across the whole range', () => {
    const { slots } = buildTimeline([], { range: '24h', bucketMinutes: 15 }, now);
    // 24h of 15-minute buckets, plus the bucket that is still in progress.
    expect(slots).toHaveLength(97);
    expect(new Date(slots[0].time).toISOString()).toBe('2026-12-16T12:00:00.000Z');
    expect(new Date(slots.at(-1).time).toISOString()).toBe('2026-12-17T12:00:00.000Z');
    expect(slots.every((slot) => slot.point === null)).toBe(true);
  });

  it('puts each server bucket in its matching slot and leaves gaps empty', () => {
    const series = [
      { time: '2026-12-17T07:45:00.000Z', checks: 3, uptime: 100, avgResponseMs: 200 },
      { time: '2026-12-17T11:45:00.000Z', checks: 3, uptime: 66.67, avgResponseMs: 900 },
    ];
    const { slots } = buildTimeline(series, { range: '24h', bucketMinutes: 15 }, now);

    const filled = slots.filter((slot) => slot.point);
    expect(filled.map((slot) => slot.point)).toEqual(series);
    expect(new Date(filled[1].time).toISOString()).toBe('2026-12-17T11:45:00.000Z');
  });

  it('uses the bucket size of each range', () => {
    expect(buildTimeline([], { range: '7d', bucketMinutes: 120 }, now).slots).toHaveLength(85);
    expect(buildTimeline([], { range: '30d', bucketMinutes: 360 }, now).slots).toHaveLength(121);
  });

  it('reports the exact time window for the chart axis', () => {
    const { windowStart, windowEnd } = buildTimeline([], { range: '24h', bucketMinutes: 15 }, now);
    expect(windowEnd - windowStart).toBe(86_400_000);
    expect(windowEnd).toBe(now);
  });
});
