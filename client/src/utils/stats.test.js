import { describe, expect, it } from 'vitest';
import { buildTimeTicks, buildTimeline } from './stats.js';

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

describe('buildTimeTicks', () => {
  const end = new Date(2026, 11, 17, 13, 37).getTime(); // local time
  const window = (days) => [end - days * 86_400_000, end];
  const inWindow = ([start, stop], ticks) => ticks.every((t) => t >= start && t <= stop);

  it('labels the 24h chart every 4 hours on the hour', () => {
    const ticks = buildTimeTicks('24h', window(1));
    const dates = ticks.map((t) => new Date(t));

    expect(ticks).toHaveLength(6);
    expect(inWindow(window(1), ticks)).toBe(true);
    expect(dates.every((d) => d.getHours() % 4 === 0 && d.getMinutes() === 0)).toBe(true);
    expect(dates[0].getHours()).toBe(16); // first multiple of 4 hours after 13:37 the day before
  });

  it('labels the 7-day chart at every midnight', () => {
    const ticks = buildTimeTicks('7d', window(7));
    const dates = ticks.map((t) => new Date(t));

    expect(ticks).toHaveLength(7);
    expect(inWindow(window(7), ticks)).toBe(true);
    expect(dates.every((d) => d.getHours() === 0 && d.getMinutes() === 0)).toBe(true);
    expect(dates.map((d) => d.getDate())).toEqual([11, 12, 13, 14, 15, 16, 17]);
  });

  it('labels the 30-day chart at every 5th midnight', () => {
    const ticks = buildTimeTicks('30d', window(30));
    const dates = ticks.map((t) => new Date(t));

    expect(ticks).toHaveLength(6);
    expect(inWindow(window(30), ticks)).toBe(true);
    expect(dates.every((d) => d.getHours() === 0)).toBe(true);
    expect(dates[0].getDate()).toBe(18); // 18 Nov, the first midnight in the window
    expect(dates[1].getDate()).toBe(23);
  });
});
