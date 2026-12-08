import app from './app.js';
import env from './config/env.js';
import pool from './config/db.js';
import { startBackgroundJobs, stopJobs } from './jobs/index.js';

const server = app.listen(env.port, () => {
  console.log(`[server] API running on http://localhost:${env.port} (${env.nodeEnv})`);
  startBackgroundJobs();
});

const shutdown = (signal) => {
  console.log(`[server] ${signal} received, shutting down`);
  stopJobs();
  server.close(() => pool.end().finally(() => process.exit(0)));
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
