import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { startScheduler } from './jobs/scheduler.js';

async function start() {
  await connectDB(env.MONGODB_URI);

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`StatusPulse API listening on http://localhost:${env.PORT}`);
  });

  const stopScheduler = env.SCHEDULER_ENABLED ? startScheduler() : () => {};

  // Graceful shutdown: stop scheduling checks and accepting requests, then close
  // the DB connection. Hosting platforms send SIGTERM before stopping the app.
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down...`);
    stopScheduler();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    // Force-exit if open connections keep the server alive too long.
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
