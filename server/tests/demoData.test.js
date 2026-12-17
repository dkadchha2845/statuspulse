import { describe, expect, it } from 'vitest';
import { DAY, DEMO_MONITORS, createRandom, generateHistory } from '../scripts/demoData.js';
import { FAILURE_THRESHOLD } from '../src/constants/monitor.js';

const NOW = Date.UTC(2026, 11, 17, 12, 0, 0);
const byName = (name) => DEMO_MONITORS.find((monitor) => monitor.name === name);
const history = (name) => generateHistory(byName(name), NOW, createRandom(42));

describe('demo data generator', () => {
  it('is deterministic for the same seed', () => {
    expect(history('Company website')).toEqual(history('Company website'));
  });

  it('spaces checks by the monitor interval across the history window', () => {
    const { checks } = history('Company website');

    expect(checks[0].checkedAt.getTime()).toBe(NOW - 30 * DAY);
    expect(checks[1].checkedAt - checks[0].checkedAt).toBe(5 * 60_000);
    expect(checks.at(-1).checkedAt.getTime()).toBeLessThanOrEqual(NOW);
  });

  it('opens an incident at the confirming failure and closes it on the next success', () => {
    const { checks, incidents, state } = history('Company website');
    const [incident] = incidents;

    expect(incidents).toHaveLength(1);
    expect(incident.cause).toBe('HTTP 503');
    const firstFailure = checks.findIndex((check) => !check.ok);
    const confirming = checks[firstFailure + FAILURE_THRESHOLD - 1];
    expect(incident.startedAt).toEqual(confirming.checkedAt);
    const recovery = checks.slice(firstFailure).find((check) => check.ok);
    expect(incident.resolvedAt).toEqual(recovery.checkedAt);
    expect(incident.durationMs).toBe(recovery.checkedAt - confirming.checkedAt);
    expect(state).toMatchObject({ status: 'up', consecutiveFailures: 0, lastError: null });
  });

  it('leaves a monitor that is still failing down with one ongoing incident', () => {
    const { incidents, state } = history('Checkout API');

    expect(incidents.map((incident) => incident.cause)).toEqual(['HTTP 502', 'DNS lookup failed']);
    expect(incidents[0].resolvedAt).not.toBeNull();
    expect(incidents[1].resolvedAt).toBeNull();
    expect(state).toMatchObject({ status: 'down', lastError: 'DNS lookup failed' });
    expect(state.consecutiveFailures).toBeGreaterThanOrEqual(FAILURE_THRESHOLD);
  });

  it('stops the history of a paused monitor at the moment it was paused', () => {
    const config = byName('Legacy landing page');
    const { checks } = history('Legacy landing page');

    expect(checks.at(-1).checkedAt.getTime()).toBeLessThanOrEqual(NOW - config.pausedAgo);
  });

  it('only uses settings the Monitor model accepts', () => {
    for (const config of DEMO_MONITORS) {
      expect([1, 5, 10, 15, 30, 60]).toContain(config.intervalMinutes);
      expect(config.historyDays).toBeLessThanOrEqual(30); // checks expire after 30 days
    }
  });
});
