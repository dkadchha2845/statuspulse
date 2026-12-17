import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { env, isTest } from './config/env.js';
import apiRoutes from './routes/index.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { DEFAULT_CLIENT_DIR, serveClient } from './middleware/serveClient.js';
import { ApiError } from './utils/ApiError.js';

/**
 * Builds the Express app without starting it. server.js calls listen();
 * tests pass the app straight to Supertest, so no port is needed.
 *
 * `clientDir`: folder of the built React app to serve, or null for API only.
 */
export function createApp({ clientDir = env.SERVE_CLIENT ? DEFAULT_CLIENT_DIR : null } = {}) {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet());
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());
  if (!isTest) app.use(morgan('dev'));

  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      skip: () => isTest,
      handler: (req, res, next) =>
        next(new ApiError(429, 'RATE_LIMITED', 'Too many requests, please try again later')),
    }),
  );

  app.use('/api', apiRoutes);
  if (clientDir) app.use(serveClient(clientDir));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
