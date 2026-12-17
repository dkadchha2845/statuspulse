import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, loginAsNewUser } from './helpers.js';
import { User } from '../src/models/User.js';

const validUser = { name: 'Asha', email: 'asha@example.com', password: 'secret123' };

describe('POST /api/auth/register', () => {
  it('creates the user, hashes the password and sets an httpOnly cookie', async () => {
    const res = await request(app).post('/api/auth/register').send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ name: 'Asha', email: 'asha@example.com' });
    expect(res.body.data.user.id).toEqual(expect.any(String));
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^sp_token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const stored = await User.findOne({ email: 'asha@example.com' }).select('+passwordHash');
    expect(stored.passwordHash).not.toBe('secret123');
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$/); // bcrypt hash format
  });

  it('normalises the email to lower case', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, email: '  Asha@Example.COM ' });

    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('asha@example.com');
  });

  it('rejects a duplicate email (case-insensitive) with 409', async () => {
    await request(app).post('/api/auth/register').send(validUser).expect(201);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, email: 'ASHA@example.com' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('returns field-level errors for invalid input', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: '', email: 'not-an-email', password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('rejects passwords longer than 72 characters (bcrypt limit)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, password: 'a'.repeat(73) });

    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with correct credentials', async () => {
    await request(app).post('/api/auth/register').send(validUser);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ASHA@example.com', password: 'secret123' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('asha@example.com');
    expect(res.headers['set-cookie'][0]).toMatch(/^sp_token=/);
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    await request(app).post('/api/auth/register').send(validUser);

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: 'wrong-password' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'secret123' });

    for (const res of [wrongPassword, unknownEmail]) {
      expect(res.status).toBe(401);
      expect(res.body.error).toMatchObject({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
    }
  });
});

describe('GET /api/auth/me and logout', () => {
  it('returns the current user when logged in', async () => {
    const { agent, user } = await loginAsNewUser();

    const res = await agent.get('/api/auth/me');

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ id: user.id, email: user.email });
  });

  it('returns 401 without a cookie', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 for a tampered token', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'sp_token=not.a.real.token');

    expect(res.status).toBe(401);
  });

  it('returns 401 if the user was deleted after logging in', async () => {
    const { agent, user } = await loginAsNewUser();
    await User.findByIdAndDelete(user.id);

    const res = await agent.get('/api/auth/me');

    expect(res.status).toBe(401);
  });

  it('logout clears the cookie so /me is unauthorised again', async () => {
    const { agent } = await loginAsNewUser();

    const logout = await agent.post('/api/auth/logout');
    expect(logout.status).toBe(204);
    expect(logout.headers['set-cookie'][0]).toMatch(/sp_token=;/);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
  });
});
