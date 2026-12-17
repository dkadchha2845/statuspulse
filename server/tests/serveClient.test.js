import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

// A tiny fake Vite build: index.html plus one hashed asset. It lives under a
// dot-folder on purpose: serving index.html once failed for such paths.
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), '.statuspulse-'));
const clientDir = path.join(tempDir, 'dist');
fs.mkdirSync(clientDir);
fs.mkdirSync(path.join(clientDir, 'assets'));
fs.writeFileSync(path.join(clientDir, 'index.html'), '<!doctype html><div id="root"></div>');
fs.writeFileSync(path.join(clientDir, 'assets', 'index-abc123.js'), 'console.log("app")');
fs.writeFileSync(path.join(clientDir, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');

const app = createApp({ clientDir });

afterAll(() => fs.rmSync(tempDir, { recursive: true, force: true }));

describe('serving the built client', () => {
  it.each(['/', '/login', '/monitors/665f1c2e8a1b2c3d4e5f6a7b', '/incidents?status=open'])(
    'returns index.html for the page %s, so React Router can render it',
    async (url) => {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.headers['cache-control']).toBe('no-cache');
      expect(res.text).toContain('<div id="root">');
    },
  );

  it('serves hashed assets with a long cache lifetime', async () => {
    const res = await request(app).get('/assets/index-abc123.js');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.headers['cache-control']).toContain('immutable');
  });

  it('serves other static files such as the favicon', async () => {
    const res = await request(app).get('/favicon.svg');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/svg/);
  });

  it('still answers the API', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
  });

  it.each(['/api/does-not-exist', '/api', '/assets/missing.js', '/missing.png'])(
    'returns a JSON 404 (not the page) for %s',
    async (url) => {
      const res = await request(app).get(url);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    },
  );

  it('fails fast when the client has not been built', () => {
    expect(() => createApp({ clientDir: path.join(clientDir, 'nope') })).toThrow(
      /Run "npm run build" first/,
    );
  });
});
