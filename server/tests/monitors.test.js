import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, loginAsNewUser } from './helpers.js';
import { Monitor } from '../src/models/Monitor.js';
import { Check } from '../src/models/Check.js';
import { Incident } from '../src/models/Incident.js';
import * as monitorService from '../src/services/monitor.service.js';

const validMonitor = { name: 'Example', url: 'https://example.com' };

async function createMonitor(agent, body = validMonitor) {
  const res = await agent.post('/api/monitors').send(body).expect(201);
  return res.body.data;
}

describe('POST /api/monitors', () => {
  it('creates a monitor with sensible defaults', async () => {
    const { agent, user } = await loginAsNewUser();

    const monitor = await createMonitor(agent);

    expect(monitor).toMatchObject({
      name: 'Example',
      url: 'https://example.com',
      method: 'GET',
      intervalMinutes: 5,
      timeoutMs: 10000,
      expectedStatus: null,
      isActive: true,
      status: 'pending',
      consecutiveFailures: 0,
      owner: user.id,
    });
    expect(new Date(monitor.nextCheckAt).getTime()).toBeLessThanOrEqual(Date.now());
    expect(monitor).not.toHaveProperty('slot'); // internal, only used for the limit
  });

  it('ignores fields the client must not set (owner, status)', async () => {
    const { agent, user } = await loginAsNewUser();

    const monitor = await createMonitor(agent, {
      ...validMonitor,
      owner: '507f1f77bcf86cd799439011',
      status: 'up',
      consecutiveFailures: 99,
    });

    expect(monitor.owner).toBe(user.id);
    expect(monitor.status).toBe('pending');
    expect(monitor.consecutiveFailures).toBe(0);
  });

  it('validates every field', async () => {
    const { agent } = await loginAsNewUser();

    const res = await agent.post('/api/monitors').send({
      name: '',
      url: 'ftp://example.com',
      method: 'POST',
      intervalMinutes: 7,
      timeoutMs: 500,
      expectedStatus: 700,
    });

    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d) => d.field).sort();
    expect(fields).toEqual(
      ['expectedStatus', 'intervalMinutes', 'method', 'name', 'timeoutMs', 'url'].sort(),
    );
  });

  it('enforces the per-user monitor limit', async () => {
    const { agent, user } = await loginAsNewUser();
    await Monitor.insertMany(
      Array.from({ length: 20 }, (_, i) => ({ ...validMonitor, name: `M${i}`, owner: user.id })),
    );

    const res = await agent.post('/api/monitors').send(validMonitor);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('MONITOR_LIMIT_REACHED');
  });

  it('requires login', async () => {
    const res = await request(app).post('/api/monitors').send(validMonitor);
    expect(res.status).toBe(401);
  });
});

// These call the service directly: requests sent through supertest finish one
// after another too quickly to overlap, so they never reproduced the race.
describe('monitor limit with simultaneous creates', () => {
  function createMany(ownerId, count) {
    return Promise.allSettled(
      Array.from({ length: count }, (_, i) =>
        monitorService.createMonitor(ownerId, { ...validMonitor, name: `M${i}` }),
      ),
    );
  }

  function summarize(results) {
    return {
      created: results.filter((r) => r.status === 'fulfilled').length,
      limitErrors: results.filter((r) => r.reason?.code === 'MONITOR_LIMIT_REACHED').length,
    };
  }

  it('never lets an account go over the limit', async () => {
    const { user } = await loginAsNewUser();

    const results = await createMany(user.id, 25);

    expect(summarize(results)).toEqual({ created: 20, limitErrors: 5 });
    expect(await Monitor.countDocuments({ owner: user.id })).toBe(20);
  });

  it('counts monitors created before the fix (they have no slot)', async () => {
    const { user } = await loginAsNewUser();
    await Monitor.insertMany(
      Array.from({ length: 18 }, (_, i) => ({ ...validMonitor, name: `Old${i}`, owner: user.id })),
    );

    const results = await createMany(user.id, 5);

    expect(summarize(results)).toEqual({ created: 2, limitErrors: 3 });
    expect(await Monitor.countDocuments({ owner: user.id })).toBe(20);
  });

  it('lets a new monitor take the place of a deleted one', async () => {
    const { user } = await loginAsNewUser();
    const results = await createMany(user.id, 20);
    const deleted = results[7].value;

    await monitorService.deleteMonitor(user.id, deleted.id);
    const [again] = await createMany(user.id, 1);

    expect(again.status).toBe('fulfilled');
    expect(await Monitor.countDocuments({ owner: user.id })).toBe(20);
  });
});

describe('GET /api/monitors', () => {
  it("lists only the user's own monitors, newest first, with 24h stats", async () => {
    const { agent } = await loginAsNewUser();
    const { agent: otherAgent } = await loginAsNewUser();
    const first = await createMonitor(agent, { ...validMonitor, name: 'First' });
    await createMonitor(agent, { ...validMonitor, name: 'Second' });
    await createMonitor(otherAgent, { ...validMonitor, name: 'Not mine' });

    // 3 successful checks (100, 200, 300 ms) and 1 failure for "First".
    const now = Date.now();
    await Check.insertMany([
      { monitor: first.id, ok: true, statusCode: 200, responseTimeMs: 100, checkedAt: now - 1000 },
      { monitor: first.id, ok: true, statusCode: 200, responseTimeMs: 200, checkedAt: now - 2000 },
      { monitor: first.id, ok: true, statusCode: 200, responseTimeMs: 300, checkedAt: now - 3000 },
      { monitor: first.id, ok: false, statusCode: 500, responseTimeMs: 900, checkedAt: now - 4000 },
    ]);

    const res = await agent.get('/api/monitors');

    expect(res.status).toBe(200);
    expect(res.body.data.map((m) => m.name)).toEqual(['Second', 'First']);
    const firstStats = res.body.data[1];
    expect(firstStats.uptime24h).toBe(75);
    expect(firstStats.avgResponseMs24h).toBe(200); // failures excluded from the average
    expect(res.body.data[0].uptime24h).toBeNull(); // no checks yet
  });
});

describe('GET/PATCH/DELETE /api/monitors/:id', () => {
  it("returns 404 for another user's monitor and 400 for a malformed id", async () => {
    const { agent } = await loginAsNewUser();
    const { agent: otherAgent } = await loginAsNewUser();
    const monitor = await createMonitor(otherAgent);

    const notMine = await agent.get(`/api/monitors/${monitor.id}`);
    expect(notMine.status).toBe(404);

    const badId = await agent.get('/api/monitors/not-an-id');
    expect(badId.status).toBe(400);
    expect(badId.body.error.code).toBe('INVALID_ID');
  });

  it('renaming keeps the current status', async () => {
    const { agent } = await loginAsNewUser();
    const monitor = await createMonitor(agent);
    await Monitor.updateOne({ _id: monitor.id }, { status: 'up', lastStatusCode: 200 });

    const res = await agent.patch(`/api/monitors/${monitor.id}`).send({ name: 'Renamed' });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Renamed', status: 'up', lastStatusCode: 200 });
  });

  it('changing the URL resets the status and closes the open incident', async () => {
    const { agent, user } = await loginAsNewUser();
    const monitor = await createMonitor(agent);
    await Monitor.updateOne({ _id: monitor.id }, { status: 'down', consecutiveFailures: 3 });
    await Incident.create({
      monitor: monitor.id,
      owner: user.id,
      startedAt: new Date(Date.now() - 60_000),
      cause: 'HTTP 503',
    });

    const res = await agent
      .patch(`/api/monitors/${monitor.id}`)
      .send({ url: 'https://example.org' });

    expect(res.body.data).toMatchObject({
      url: 'https://example.org',
      status: 'pending',
      consecutiveFailures: 0,
    });
    const incident = await Incident.findOne({ monitor: monitor.id });
    expect(incident.resolvedAt).not.toBeNull();
    expect(incident.durationMs).toBeGreaterThanOrEqual(60_000);
  });

  it('rejects an empty update', async () => {
    const { agent } = await loginAsNewUser();
    const monitor = await createMonitor(agent);

    const res = await agent.patch(`/api/monitors/${monitor.id}`).send({});

    expect(res.status).toBe(400);
  });

  it('delete removes the monitor with its checks and incidents', async () => {
    const { agent, user } = await loginAsNewUser();
    const monitor = await createMonitor(agent);
    await Check.create({ monitor: monitor.id, ok: true, statusCode: 200, responseTimeMs: 50 });
    await Incident.create({
      monitor: monitor.id,
      owner: user.id,
      startedAt: new Date(),
      cause: 'x',
    });

    const res = await agent.delete(`/api/monitors/${monitor.id}`);

    expect(res.status).toBe(204);
    expect(await Monitor.countDocuments({ _id: monitor.id })).toBe(0);
    expect(await Check.countDocuments({ monitor: monitor.id })).toBe(0);
    expect(await Incident.countDocuments({ monitor: monitor.id })).toBe(0);

    const again = await agent.delete(`/api/monitors/${monitor.id}`);
    expect(again.status).toBe(404);
  });
});

describe('pause / resume', () => {
  it('pause stops the monitor and closes its incident; resume restarts it as pending', async () => {
    const { agent, user } = await loginAsNewUser();
    const monitor = await createMonitor(agent);
    await Monitor.updateOne({ _id: monitor.id }, { status: 'down', consecutiveFailures: 2 });
    await Incident.create({
      monitor: monitor.id,
      owner: user.id,
      startedAt: new Date(),
      cause: 'x',
    });

    const paused = await agent.post(`/api/monitors/${monitor.id}/pause`);
    expect(paused.status).toBe(200);
    expect(paused.body.data.isActive).toBe(false);
    expect(await Incident.countDocuments({ monitor: monitor.id, resolvedAt: null })).toBe(0);

    const resumed = await agent.post(`/api/monitors/${monitor.id}/resume`);
    expect(resumed.body.data).toMatchObject({
      isActive: true,
      status: 'pending',
      consecutiveFailures: 0,
    });
  });
});
