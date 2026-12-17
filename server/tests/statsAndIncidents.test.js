import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, loginAsNewUser } from './helpers.js';
import { Check } from '../src/models/Check.js';
import { Incident } from '../src/models/Incident.js';

async function setup() {
  const session = await loginAsNewUser();
  const res = await session.agent
    .post('/api/monitors')
    .send({ name: 'Site', url: 'https://example.com' })
    .expect(201);
  return { ...session, monitor: res.body.data };
}

// A fixed time at the start of a 15-minute bucket, 2 hours ago.
function bucketStart(hoursAgo) {
  const t = new Date(Date.now() - hoursAgo * 60 * 60 * 1000);
  t.setUTCMinutes(Math.floor(t.getUTCMinutes() / 15) * 15, 0, 0);
  return t;
}

describe('GET /api/monitors/:id/stats', () => {
  it('returns uptime, average response time and time buckets', async () => {
    const { agent, monitor } = await setup();
    const b1 = bucketStart(3);
    const b2 = bucketStart(2);
    const at = (base, minutes) => new Date(base.getTime() + minutes * 60_000);
    await Check.insertMany([
      { monitor: monitor.id, ok: true, statusCode: 200, responseTimeMs: 100, checkedAt: at(b1, 1) },
      { monitor: monitor.id, ok: true, statusCode: 200, responseTimeMs: 300, checkedAt: at(b1, 6) },
      { monitor: monitor.id, ok: false, statusCode: 500, responseTimeMs: 50, checkedAt: at(b2, 1) },
      { monitor: monitor.id, ok: true, statusCode: 200, responseTimeMs: 200, checkedAt: at(b2, 6) },
      // older than 24h → excluded from the 24h range
      {
        monitor: monitor.id,
        ok: false,
        statusCode: 500,
        responseTimeMs: 10,
        checkedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      },
    ]);

    const res = await agent.get(`/api/monitors/${monitor.id}/stats?range=24h`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      range: '24h',
      bucketMinutes: 15,
      uptime: 75,
      avgResponseMs: 200,
      totalChecks: 4,
      failedChecks: 1,
    });
    expect(res.body.data.series).toEqual([
      { time: b1.toISOString(), checks: 2, uptime: 100, avgResponseMs: 200 },
      { time: b2.toISOString(), checks: 2, uptime: 50, avgResponseMs: 200 },
    ]);
  });

  it('returns nulls when there are no checks', async () => {
    const { agent, monitor } = await setup();

    const res = await agent.get(`/api/monitors/${monitor.id}/stats`);

    expect(res.body.data).toMatchObject({
      range: '24h',
      uptime: null,
      avgResponseMs: null,
      totalChecks: 0,
      series: [],
    });
  });

  it('rejects an unknown range', async () => {
    const { agent, monitor } = await setup();

    const res = await agent.get(`/api/monitors/${monitor.id}/stats?range=1y`);

    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('range');
  });
});

describe('GET /api/monitors/:id/checks', () => {
  it('pages through checks newest first', async () => {
    const { agent, monitor } = await setup();
    const now = Date.now();
    await Check.insertMany(
      Array.from({ length: 5 }, (_, i) => ({
        monitor: monitor.id,
        ok: true,
        statusCode: 200,
        responseTimeMs: i,
        checkedAt: new Date(now - i * 60_000),
      })),
    );

    const page1 = await agent.get(`/api/monitors/${monitor.id}/checks?limit=3`);
    expect(page1.body.data.map((c) => c.responseTimeMs)).toEqual([0, 1, 2]);
    expect(page1.body.meta.nextCursor).not.toBeNull();

    const page2 = await agent.get(
      `/api/monitors/${monitor.id}/checks?limit=3&before=${page1.body.meta.nextCursor}`,
    );
    expect(page2.body.data.map((c) => c.responseTimeMs)).toEqual([3, 4]);
    expect(page2.body.meta.nextCursor).toBeNull();
  });

  it("does not expose another user's checks", async () => {
    const { monitor } = await setup();
    const { agent: stranger } = await loginAsNewUser();

    const res = await stranger.get(`/api/monitors/${monitor.id}/checks`);

    expect(res.status).toBe(404);
  });
});

describe('GET /api/incidents', () => {
  it('lists the user’s incidents with monitor details and filters by status', async () => {
    const { agent, user, monitor } = await setup();
    const other = await setup();
    const now = Date.now();
    await Incident.insertMany([
      {
        monitor: monitor.id,
        owner: user.id,
        startedAt: new Date(now - 3_600_000),
        resolvedAt: new Date(now - 3_000_000),
        durationMs: 600_000,
        cause: 'HTTP 502',
      },
      { monitor: monitor.id, owner: user.id, startedAt: new Date(now - 60_000), cause: 'Timeout' },
      { monitor: other.monitor.id, owner: other.user.id, startedAt: new Date(), cause: 'x' },
    ]);

    const all = await agent.get('/api/incidents');
    expect(all.status).toBe(200);
    expect(all.body.data.map((i) => i.cause)).toEqual(['Timeout', 'HTTP 502']);
    expect(all.body.data[0].monitor).toMatchObject({ id: monitor.id, name: 'Site' });

    const open = await agent.get('/api/incidents?status=open');
    expect(open.body.data.map((i) => i.cause)).toEqual(['Timeout']);

    const resolved = await agent.get('/api/incidents?status=resolved');
    expect(resolved.body.data.map((i) => i.cause)).toEqual(['HTTP 502']);
  });

  it('validates the status and monitorId query params', async () => {
    const { agent } = await setup();

    expect((await agent.get('/api/incidents?status=broken')).status).toBe(400);
    expect((await agent.get('/api/incidents?monitorId=123')).status).toBe(400);
  });

  it('requires login', async () => {
    expect((await request(app).get('/api/incidents')).status).toBe(401);
  });
});
