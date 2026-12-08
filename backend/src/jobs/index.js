import env from '../config/env.js';
import { registerJob, startJobs, stopJobs } from './scheduler.js';
import { LIVE_MONITOR_JOB, runLiveMonitor } from './liveMonitor.job.js';
import { REPLAY_SYNC_JOB, ARCHIVE_CHECK_JOB, PUSH_RENEW_JOB } from './replay.jobs.js';
import { runReplaySync, runArchiveCheck } from '../modules/videos/replay.service.js';
import { runPushRenew } from '../modules/youtube/push.service.js';
import { HEALTH_CHECK_JOB, runHealthCheck } from '../modules/monitoring/health.service.js';

registerJob(LIVE_MONITOR_JOB, {
  intervalMs: env.jobs.livePollSeconds * 1000,
  handler: runLiveMonitor,
});

// Phase 4: find new uploads, then check / publish replays.
registerJob(REPLAY_SYNC_JOB, {
  intervalMs: env.jobs.replaySyncSeconds * 1000,
  handler: runReplaySync,
});

registerJob(ARCHIVE_CHECK_JOB, {
  intervalMs: env.jobs.replayCheckSeconds * 1000,
  handler: runArchiveCheck,
});

// Phase 5: raise / resolve admin alerts from the system state.
registerJob(HEALTH_CHECK_JOB, {
  intervalMs: env.monitoring.healthCheckSeconds * 1000,
  handler: runHealthCheck,
});

// Only useful with push notifications on; it is a no-op otherwise.
if (env.push.enabled) {
  registerJob(PUSH_RENEW_JOB, { intervalMs: 6 * 3600 * 1000, handler: runPushRenew });
}

export const startBackgroundJobs = () => {
  if (!env.jobs.enabled) {
    console.log('[jobs] background jobs disabled (JOBS_ENABLED=false)');
    return;
  }
  startJobs();
};

export { stopJobs };
