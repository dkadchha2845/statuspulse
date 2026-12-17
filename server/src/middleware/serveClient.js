import fs from 'node:fs';
import path from 'node:path';
import express from 'express';

/** Where `npm run build` (Vite) puts the React app. */
export const DEFAULT_CLIENT_DIR = path.resolve(import.meta.dirname, '../../../client/dist');

/**
 * Serves the built React app from this server, so the whole product runs as one
 * web service on one origin (the login cookie stays first-party, no CORS needed).
 *
 * - /assets/* are Vite's hashed bundles: safe to cache for a year.
 * - Any other GET outside /api that is not a file (e.g. /monitors/123) gets
 *   index.html, so React Router can handle deep links and page refreshes.
 * - Unknown /api routes and missing files still fall through to the JSON 404.
 */
export function serveClient(clientDir = DEFAULT_CLIENT_DIR) {
  const indexFile = path.join(clientDir, 'index.html');
  if (!fs.existsSync(indexFile)) {
    throw new Error(`Client build not found at ${indexFile}. Run "npm run build" first.`);
  }

  const router = express.Router();

  router.use(
    '/assets',
    express.static(path.join(clientDir, 'assets'), { immutable: true, maxAge: '1y' }),
  );
  router.use(express.static(clientDir, { index: false }));

  router.use((req, res, next) => {
    const isPageRequest =
      (req.method === 'GET' || req.method === 'HEAD') &&
      !/^\/api(\/|$)/.test(req.path) &&
      !path.extname(req.path);
    if (!isPageRequest) return next();

    // index.html must always be revalidated so users get new deploys right away.
    res.set('Cache-Control', 'no-cache');
    // `root` matters: with a plain absolute path, send() rejects any path that has
    // a dot-folder in it (e.g. ~/.projects/statuspulse/...) and answers 404.
    res.sendFile('index.html', { root: clientDir });
  });

  return router;
}
