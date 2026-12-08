/**
 * Minimal in-process job scheduler.
 *
 * - Each job runs on a fixed interval and never overlaps with itself.
 * - A PostgreSQL advisory lock makes sure only ONE API process runs a job at a
 *   time, so running several API instances is safe.
 * - Keeps the last-run state in memory for the admin "worker status" view.
 *
 * Designed so it can later be replaced by Redis + BullMQ without touching job code:
 * a job is just `async (ctx) => result`.
 */
import pool from '../config/db.js';

const jobs = new Map();

// Stable 32-bit key per job name for pg_try_advisory_lock.
const lockKey = (name) => {
  let h = 0;
  for (const ch of `cricket-job:${name}`) h = (Math.imul(31, h) + ch.charCodeAt(0)) | 0;
  return h;
};

const runWithLock = async (job, trigger) => {
  const client = await pool.connect();
  let locked = false;
  try {
    locked = (await client.query('SELECT pg_try_advisory_lock($1) AS ok', [lockKey(job.name)])).rows[0].ok;
    if (!locked) return { skipped: 'Another process is running this job' };
    return await job.handler({ trigger });
  } finally {
    if (locked) await client.query('SELECT pg_advisory_unlock($1)', [lockKey(job.name)]).catch(() => {});
    client.release();
  }
};

/** Run a job now (used by the interval timer and by "run now" admin actions). */
export const runJob = async (name, trigger = 'manual') => {
  const job = jobs.get(name);
  if (!job) throw new Error(`Unknown job: ${name}`);
  if (job.running) return { skipped: 'Job is already running' };

  job.running = true;
  const started = Date.now();
  job.state.lastStartedAt = new Date(started);
  try {
    const result = await runWithLock(job, trigger);
    job.state.lastResult = result ?? null;
    job.state.lastError = null;
    job.state.lastSuccessAt = new Date();
    return result;
  } catch (err) {
    job.state.lastError = err.message;
    job.state.lastErrorAt = new Date();
    job.state.consecutiveFailures += 1;
    console.error(`[jobs] ${name} failed:`, err.message);
    return { error: err.message };
  } finally {
    if (!job.state.lastError) job.state.consecutiveFailures = 0;
    job.state.lastDurationMs = Date.now() - started;
    job.state.runs += 1;
    job.running = false;
  }
};

export const registerJob = (name, { intervalMs, handler, runOnStart = true }) => {
  jobs.set(name, {
    name,
    intervalMs,
    handler,
    runOnStart,
    running: false,
    timer: null,
    state: { runs: 0, consecutiveFailures: 0, lastStartedAt: null, lastSuccessAt: null, lastError: null, lastResult: null },
  });
};

export const startJobs = () => {
  for (const job of jobs.values()) {
    if (job.timer) continue;
    job.timer = setInterval(() => runJob(job.name, 'interval'), job.intervalMs);
    job.timer.unref?.();
    if (job.runOnStart) setTimeout(() => runJob(job.name, 'startup'), 3000).unref?.();
    console.log(`[jobs] ${job.name} scheduled every ${Math.round(job.intervalMs / 1000)}s`);
  }
};

export const stopJobs = () => {
  for (const job of jobs.values()) {
    clearInterval(job.timer);
    job.timer = null;
  }
};

export const getJobsStatus = () =>
  [...jobs.values()].map((j) => ({
    name: j.name,
    interval_seconds: Math.round(j.intervalMs / 1000),
    running: j.running,
    scheduled: Boolean(j.timer),
    next_run_at: j.state.lastStartedAt && j.timer ? new Date(j.state.lastStartedAt.getTime() + j.intervalMs) : null,
    runs: j.state.runs,
    last_started_at: j.state.lastStartedAt,
    last_success_at: j.state.lastSuccessAt,
    last_duration_ms: j.state.lastDurationMs ?? null,
    last_error: j.state.lastError,
    last_error_at: j.state.lastErrorAt ?? null,
    consecutive_failures: j.state.consecutiveFailures,
    last_result: j.state.lastResult,
  }));
