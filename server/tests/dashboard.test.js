import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, loginAsNewUser } from './helpers.js';
import { Monitor } from '../src/models/Monitor.js';
import { Check } from '../src/models/Check.js';
import { Incident } from '../src/models/Incident.js';

describe('GET /api/dashboard/summary', () => {
  it('returns zeros and nulls for a fresh account', async () => {
    const { agent } = await loginAsNewUser();

    const res = await agent.get('/api/dashboard/summary');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      monitors: { total: 0, up: 0, down: 0, pending: 0, paused: 0 },
      openIncidents: 0,
      uptime24h: null,
      avgResponseMs24h: null,
    });
  });

  it('counts monitors by status and treats paused separately', async () => {
    const { agent, user } = await loginAsNewUser();

    // Create four monitors via the API, then adjust status/isActive directly.
    const mk = (name) =>
      agent.post('/api/monitors').send({ name, url: 'https://example.com' }).expect(201);
    // The third monitor is not needed by name: it keeps the default 'pending' status.
    const [r1, r2, , r4] = await Promise.all([
      mk('up-monitor'),
      mk('down-monitor'),
      mk('pending-monitor'),
      mk('paused-monitor'),
    ]);

    await Monitor.findByIdAndUpdate(r1.body.data.id, { status: 'up' });
    await Monitor.findByIdAndUpdate(r2.body.data.id, { status: 'down' });
    // r3 stays pending (model default)
    // r4: isActive=false; its status field is 'up' but it must count only as paused
    await Monitor.findByIdAndUpdate(r4.body.data.id, { isActive: false, status: 'up' });

    // One open incident belonging to this user
    await Incident.create({
      monitor: r2.body.data.id,
      owner: user.id,
      startedAt: new Date(),
      cause: 'HTTP 500',
    });

    // 4 checks in the last 24 h: 3 ok (100 ms, 200 ms, 300 ms), 1 failed (50 ms ignored)
    const now = Date.now();
    await Check.insertMany([
      {
        monitor: r1.body.data.id,
        ok: true,
        statusCode: 200,
        responseTimeMs: 100,
        checkedAt: new Date(now - 60_000),
      },
      {
        monitor: r1.body.data.id,
        ok: true,
        statusCode: 200,
        responseTimeMs: 200,
        checkedAt: new Date(now - 120_000),
      },
      {
        monitor: r2.body.data.id,
        ok: false,
        statusCode: 500,
        responseTimeMs: 50,
        checkedAt: new Date(now - 180_000),
      },
      {
        monitor: r2.body.data.id,
        ok: true,
        statusCode: 200,
        responseTimeMs: 300,
        checkedAt: new Date(now - 240_000),
      },
    ]);

    const res = await agent.get('/api/dashboard/summary');

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      monitors: { total: 4, up: 1, down: 1, pending: 1, paused: 1 },
      openIncidents: 1,
      uptime24h: 75, // toPercent(3, 4)
      avgResponseMs24h: 200, // mean of ok response times: (100+200+300)/3
    });
  });

  it('isolates data between two users', async () => {
    const userA = await loginAsNewUser();
    const userB = await loginAsNewUser();

    // User A creates a monitor and an open incident
    const res = await userA.agent
      .post('/api/monitors')
      .send({ name: 'A monitor', url: 'https://example.com' })
      .expect(201);
    const monitorId = res.body.data.id;

    await Monitor.findByIdAndUpdate(monitorId, { status: 'down' });
    await Incident.create({
      monitor: monitorId,
      owner: userA.user.id,
      startedAt: new Date(),
      cause: 'Timeout',
    });

    // User B should see their own empty state
    const resB = await userB.agent.get('/api/dashboard/summary');
    expect(resB.status).toBe(200);
    expect(resB.body.data).toEqual({
      monitors: { total: 0, up: 0, down: 0, pending: 0, paused: 0 },
      openIncidents: 0,
      uptime24h: null,
      avgResponseMs24h: null,
    });

    // User A sees only their own data
    const resA = await userA.agent.get('/api/dashboard/summary');
    expect(resA.status).toBe(200);
    expect(resA.body.data.monitors).toMatchObject({ total: 1, down: 1 });
    expect(resA.body.data.openIncidents).toBe(1);
  });

  it('requires login', async () => {
    const res = await request(app).get('/api/dashboard/summary');
    expect(res.status).toBe(401);
  });
});
