import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { Monitor } from '../src/models/Monitor.js';
import { Check } from '../src/models/Check.js';
import { runDueChecks } from '../src/jobs/scheduler.js';
import { forEachWithConcurrency } from '../src/utils/concurrency.js';
import { loginAsNewUser } from './helpers.js';
import { closedPortUrl, startTargetServer } from './targetServer.js';

let target;
beforeAll(async () => {
  target = await startTargetServer();
});
afterAll(() => target.close());

const ownerId = new mongoose.Types.ObjectId();
const minutesAgo = (n) => new Date(Date.now() - n * 60_000);

function newMonitor(overrides = {}) {
  return Monitor.create({ owner: ownerId, name: 'Site', url: target.url('/ok'), ...overrides });
}

describe('runDueChecks', () => {
  it('checks due monitors and schedules the next check one interval later', async () => {
    const due = await newMonitor({ intervalMinutes: 5, nextCheckAt: minutesAgo(1) });
    const now = new Date();

    const count = await runDueChecks({ now });

    expect(count).toBe(1);
    const updated = await Monitor.findById(due._id);
    expect(updated.status).toBe('up');
    expect(updated.nextCheckAt).toEqual(new Date(now.getTime() + 5 * 60_000));
    expect(await Check.countDocuments({ monitor: due._id })).toBe(1);
  });

  it('skips monitors that are not due yet or are paused', async () => {
    await newMonitor({ nextCheckAt: new Date(Date.now() + 60_000) });
    await newMonitor({ nextCheckAt: minutesAgo(1), isActive: false });

    expect(await runDueChecks()).toBe(0);
    expect(await Check.countDocuments()).toBe(0);
  });

  it('never checks a monitor twice when two ticks run at the same time', async () => {
    await newMonitor({ nextCheckAt: minutesAgo(1) });
    await newMonitor({ nextCheckAt: minutesAgo(2) });

    const [first, second] = await Promise.all([runDueChecks(), runDueChecks()]);

    expect(first + second).toBe(2);
    expect(await Check.countDocuments()).toBe(2);
  });

  it('keeps going when one monitor fails', async () => {
    await newMonitor({ url: target.url('/down'), nextCheckAt: minutesAgo(1) });
    await newMonitor({ url: await closedPortUrl(), nextCheckAt: minutesAgo(1) });
    await newMonitor({ url: target.url('/ok'), nextCheckAt: minutesAgo(1) });

    expect(await runDueChecks()).toBe(3);
    expect(await Check.countDocuments({ ok: true })).toBe(1);
    expect(await Check.countDocuments({ ok: false })).toBe(2);
  });
});

describe('forEachWithConcurrency', () => {
  it('never runs more tasks at once than the limit', async () => {
    let running = 0;
    let maxRunning = 0;

    await forEachWithConcurrency([1, 2, 3, 4, 5, 6, 7], 3, async () => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((resolve) => setTimeout(resolve, 10));
      running -= 1;
    });

    expect(maxRunning).toBe(3);
  });
});

describe('POST /api/monitors/:id/check', () => {
  it('runs a check immediately and returns the result', async () => {
    const { agent } = await loginAsNewUser();
    const created = await agent
      .post('/api/monitors')
      .send({ name: 'Local', url: target.url('/ok') })
      .expect(201);

    const res = await agent.post(`/api/monitors/${created.body.data.id}/check`);

    expect(res.status).toBe(200);
    expect(res.body.data.check).toMatchObject({ ok: true, statusCode: 200 });
    expect(res.body.data.monitor.status).toBe('up');
  });

  it('refuses to check a paused monitor', async () => {
    const { agent } = await loginAsNewUser();
    const created = await agent
      .post('/api/monitors')
      .send({ name: 'Local', url: target.url('/ok') })
      .expect(201);
    await agent.post(`/api/monitors/${created.body.data.id}/pause`).expect(200);

    const res = await agent.post(`/api/monitors/${created.body.data.id}/check`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('MONITOR_PAUSED');
  });
});
