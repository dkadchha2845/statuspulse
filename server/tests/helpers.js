import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();

let userCounter = 0;

/**
 * Registers a fresh user and returns a Supertest "agent" that keeps the login
 * cookie, so later requests made with it are authenticated.
 */
export async function loginAsNewUser(overrides = {}) {
  userCounter += 1;
  const credentials = {
    name: `User ${userCounter}`,
    email: `user${userCounter}@example.com`,
    password: 'password123',
    ...overrides,
  };
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send(credentials).expect(201);
  return { agent, user: res.body.data.user, credentials };
}
