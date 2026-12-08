import env from '../../config/env.js';
import ApiError from '../../utils/ApiError.js';
import { getJobsStatus, runJob } from '../../jobs/scheduler.js';
import { recentSyncLogs } from '../youtube/syncLog.model.js';
import { logAudit } from '../audit/audit.service.js';
import { sendSuccess } from '../../utils/response.js';

/** Background job health + recent YouTube sync log (admin dashboard). */
export const jobs = async (_req, res) =>
  sendSuccess(res, {
    enabled: env.jobs.enabled,
    youtube_configured: env.google.isConfigured,
    jobs: getJobsStatus(),
    recent_sync_logs: await recentSyncLogs(15),
  });

/** Run a job immediately (e.g. "Check YouTube now"). */
export const runNow = async (req, res) => {
  const name = req.params.name;
  if (!getJobsStatus().some((j) => j.name === name)) throw ApiError.notFound(`Unknown job: ${name}`);
  const result = await runJob(name, 'manual');
  await logAudit({ req, action: 'job.run_now', entityType: 'job', newValues: { name } });
  sendSuccess(res, result, { message: 'Job finished' });
};
