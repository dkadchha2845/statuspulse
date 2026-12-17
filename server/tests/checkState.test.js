import { describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { Monitor } from '../src/models/Monitor.js';
import { Check } from '../src/models/Check.js';
import { Incident } from '../src/models/Incident.js';
import { recordCheckResult } from '../src/services/check.service.js';

const ownerId = new mongoose.Types.ObjectId();

function newMonitor(overrides = {}) {
  return Monitor.create({ owner: ownerId, name: 'Site', url: 'https://example.com', ...overrides });
}

const success = (at = new Date()) => ({
  ok: true,
  statusCode: 200,
  responseTimeMs: 120,
  error: null,
  checkedAt: at,
});
const failure = (at = new Date()) => ({
  ok: false,
  statusCode: 503,
  responseTimeMs: 80,
  error: 'HTTP 503',
  checkedAt: at,
});

// Re-read the monitor before each result, as the scheduler would.
async function record(monitorId, result) {
  const monitor = await Monitor.findById(monitorId);
  return recordCheckResult(monitor, result);
}

describe('status state machine', () => {
  it('pending → up on the first successful check', async () => {
    const monitor = await newMonitor();

    const { monitor: updated, check } = await record(monitor._id, success());

    expect(updated).toMatchObject({ status: 'up', consecutiveFailures: 0, lastStatusCode: 200 });
    expect(check).toMatchObject({ ok: true, statusCode: 200, responseTimeMs: 120 });
    expect(await Check.countDocuments({ monitor: monitor._id })).toBe(1);
  });

  it('one failure does not mark the monitor down (no false alarm)', async () => {
    const monitor = await newMonitor({ status: 'up' });

    const { monitor: updated } = await record(monitor._id, failure());

    expect(updated).toMatchObject({ status: 'up', consecutiveFailures: 1, lastError: 'HTTP 503' });
    expect(await Incident.countDocuments()).toBe(0);
  });

  it('two failures in a row → down and an incident opens', async () => {
    const monitor = await newMonitor({ status: 'up' });
    const confirmedAt = new Date();

    await record(monitor._id, failure(new Date(confirmedAt.getTime() - 60_000)));
    const { monitor: updated } = await record(monitor._id, failure(confirmedAt));

    expect(updated).toMatchObject({ status: 'down', consecutiveFailures: 2 });
    const incident = await Incident.findOne({ monitor: monitor._id });
    expect(incident).toMatchObject({ cause: 'HTTP 503', resolvedAt: null });
    expect(incident.startedAt).toEqual(confirmedAt);
  });

  it('more failures while down do not open more incidents', async () => {
    const monitor = await newMonitor();

    for (let i = 0; i < 5; i += 1) await record(monitor._id, failure());

    expect(await Incident.countDocuments({ monitor: monitor._id })).toBe(1);
    expect((await Monitor.findById(monitor._id)).consecutiveFailures).toBe(5);
  });

  it('a success after downtime → up and the incident closes with its duration', async () => {
    const monitor = await newMonitor();
    const start = Date.now();
    await record(monitor._id, failure(new Date(start)));
    await record(monitor._id, failure(new Date(start + 60_000)));

    const { monitor: updated } = await record(monitor._id, success(new Date(start + 180_000)));

    expect(updated).toMatchObject({ status: 'up', consecutiveFailures: 0 });
    const incident = await Incident.findOne({ monitor: monitor._id });
    expect(incident.resolvedAt).toEqual(new Date(start + 180_000));
    expect(incident.durationMs).toBe(120_000); // from confirmation (2nd failure) to recovery
  });

  it('discards results for a monitor paused while the check was running', async () => {
    const monitor = await newMonitor();
    await Monitor.updateOne({ _id: monitor._id }, { isActive: false });

    const recorded = await recordCheckResult(monitor, failure());

    expect(recorded).toBeNull();
    expect(await Check.countDocuments()).toBe(0);
  });

  it('discards results for a monitor deleted while the check was running', async () => {
    const monitor = await newMonitor();
    await Monitor.deleteOne({ _id: monitor._id });

    expect(await recordCheckResult(monitor, success())).toBeNull();
    expect(await Check.countDocuments()).toBe(0);
  });

  it('discards results for a URL that was changed while the check was running', async () => {
    const monitor = await newMonitor();
    await Monitor.updateOne({ _id: monitor._id }, { url: 'https://example.org' });

    expect(await recordCheckResult(monitor, failure())).toBeNull();
  });

  it('two simultaneous failures at the threshold open only one incident', async () => {
    const monitor = await newMonitor({ status: 'up', consecutiveFailures: 1 });

    await Promise.all([
      recordCheckResult(monitor, failure()),
      recordCheckResult(monitor, failure()),
    ]);

    expect(await Incident.countDocuments({ monitor: monitor._id })).toBe(1);
    expect((await Monitor.findById(monitor._id)).status).toBe('down');
  });
});
