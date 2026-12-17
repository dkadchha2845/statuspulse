import { describe, expect, it } from 'vitest';
import { formatDuration, formatPercent, formatRelativeTime, formatResponseTime } from './format.js';

describe('formatResponseTime', () => {
  it('shows milliseconds under one second and seconds above', () => {
    expect(formatResponseTime(245)).toBe('245 ms');
    expect(formatResponseTime(1530)).toBe('1.53 s');
  });

  it('shows a dash when there is no value', () => {
    expect(formatResponseTime(null)).toBe('—');
    expect(formatResponseTime(undefined)).toBe('—');
  });

  it('keeps 0 ms as a real value', () => {
    expect(formatResponseTime(0)).toBe('0 ms');
  });
});

describe('formatPercent', () => {
  it('shows at most two decimals without trailing zeros', () => {
    expect(formatPercent(100)).toBe('100%');
    expect(formatPercent(99.5)).toBe('99.5%');
    expect(formatPercent(99.314)).toBe('99.31%');
    expect(formatPercent(0)).toBe('0%');
  });

  it('shows a dash when uptime is unknown (no checks yet)', () => {
    expect(formatPercent(null)).toBe('—');
  });
});

describe('formatDuration', () => {
  it('uses the two largest units', () => {
    expect(formatDuration(45_000)).toBe('45s');
    expect(formatDuration(754_000)).toBe('12m 34s');
    expect(formatDuration(11_100_000)).toBe('3h 5m');
    expect(formatDuration(2 * 86_400_000)).toBe('2d 0h');
  });

  it('never shows negative durations', () => {
    expect(formatDuration(-5000)).toBe('0s');
  });

  it('shows a dash when there is no value', () => {
    expect(formatDuration(null)).toBe('—');
  });
});

describe('formatRelativeTime', () => {
  const now = new Date('2026-12-17T12:00:00Z').getTime();
  const at = (offsetMs) => new Date(now + offsetMs).toISOString();

  it('describes past and future times in words', () => {
    expect(formatRelativeTime(at(-10_000), now)).toBe('just now');
    expect(formatRelativeTime(at(-3 * 60_000), now)).toBe('3 minutes ago');
    expect(formatRelativeTime(at(2 * 60_000), now)).toBe('in 2 minutes');
    expect(formatRelativeTime(at(-2 * 3_600_000), now)).toBe('2 hours ago');
    expect(formatRelativeTime(at(-86_400_000), now)).toBe('yesterday');
  });

  it('says "Never" for monitors that were never checked', () => {
    expect(formatRelativeTime(null, now)).toBe('Never');
  });
});
