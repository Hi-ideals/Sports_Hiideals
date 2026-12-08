/**
 * Monitoring (SRS 10: "monitor API connectivity, queue depth, worker health and failed jobs").
 *
 * runHealthCheck() is a background job: it looks at the whole system, raises an
 * alert for every problem and resolves alerts whose problem has gone away.
 * getHealth() is the detailed status report for the admin Monitoring page.
 */
import os from 'node:os';
import env from '../../config/env.js';
import { query } from '../../config/db.js';
import { getJobsStatus } from '../../jobs/scheduler.js';
import { getQuotaState } from './quota.service.js';
import { syncAlerts, summary as alertSummary } from './alert.service.js';

const startedAt = new Date();
const MIN = 60000;

/** Rules that need the database. Each returns a list of desired alerts. */
const RULES = {
  // OAuth revoked / expired / failing: "pause sync and alert admin to reconnect channel".
  async 'youtube.'() {
    if (!env.google.isConfigured) {
      return [{ key: 'youtube.not-configured', severity: 'info', category: 'youtube', title: 'YouTube integration is not configured', message: `Set ${env.google.missing.join(', ')} in backend/.env. Live and replay detection are off; manual live confirmation still works.` }];
    }
    const { rows } = await query(`SELECT id, youtube_channel_title, status, last_error, push_last_error FROM oauth_credentials`);
    const alerts = [];
    if (!rows.some((c) => c.status === 'active')) {
      alerts.push({ key: 'youtube.no-channel', severity: 'critical', category: 'youtube', title: 'No YouTube channel is connected', message: 'Connect the channel on the YouTube page. Live and replay detection are paused.' });
    }
    for (const c of rows) {
      if (c.status === 'revoked' || c.status === 'expired') {
        alerts.push({ key: `youtube.credential.${c.id}`, severity: 'critical', category: 'youtube', title: `YouTube access lost for "${c.youtube_channel_title}"`, message: `${c.last_error || 'Access was revoked or expired.'} Reconnect the channel; syncing is paused for it.`, entityType: 'oauth_credential', entityId: c.id });
      } else if (c.status === 'error') {
        alerts.push({ key: `youtube.credential.${c.id}`, severity: 'warning', category: 'youtube', title: `YouTube API errors for "${c.youtube_channel_title}"`, message: c.last_error, entityType: 'oauth_credential', entityId: c.id });
      }
      if (env.push.enabled && c.push_last_error) {
        alerts.push({ key: `youtube.push.${c.id}`, severity: 'warning', category: 'youtube', title: `Push subscription failing for "${c.youtube_channel_title}"`, message: `${c.push_last_error}. New uploads are still found by the playlist scan.`, entityType: 'oauth_credential', entityId: c.id });
      }
    }
    return alerts;
  },

  async 'quota.'() {
    const q = await getQuotaState();
    if (q.level === 'ok') return [];
    const msg = `${q.used} of ${q.limit} units used today (${q.percent}%). Resets ${q.resets_at.toISOString()}.`;
    const map = {
      warning: { severity: 'warning', title: 'YouTube quota above 80%' },
      critical: { severity: 'critical', title: 'YouTube quota above 95%: replay discovery paused' },
      exhausted: { severity: 'critical', title: 'YouTube quota used up: all YouTube calls paused' },
    };
    return [{ key: 'quota.daily', category: 'quota', message: msg, ...map[q.level] }];
  },

  // Matches the automation could not finish.
  async 'match.'() {
    const alerts = [];
    const stuckHours = env.monitoring.replayStuckHours;
    const { rows } = await query(
      `SELECT m.id, m.match_code, m.match_status, m.status_reason, m.status_changed_at, m.scheduled_at,
              EXISTS (SELECT 1 FROM match_broadcasts b WHERE b.match_id = m.id AND b.is_primary) AS has_broadcast
         FROM matches m JOIN tournaments t ON t.id = m.tournament_id
        WHERE t.status <> 'draft' AND (
              m.match_status IN ('FAILED', 'UNMATCHED')
           OR (m.match_status IN ('ENDED', 'REPLAY_PROCESSING') AND m.status_changed_at < NOW() - ($1 || ' hours')::interval)
           OR (m.match_status = 'UPCOMING' AND m.scheduled_at < NOW() - INTERVAL '30 minutes' AND m.scheduled_at > NOW() - INTERVAL '12 hours')
           OR (m.match_status = 'LIVE' AND NOT EXISTS (SELECT 1 FROM match_broadcasts b WHERE b.match_id = m.id AND b.is_primary)))`,
      [String(stuckHours)],
    );
    for (const m of rows) {
      const base = { category: 'match', entityType: 'match', entityId: m.id };
      if (m.match_status === 'FAILED' || m.match_status === 'UNMATCHED') {
        alerts.push({ ...base, key: `match.failed.${m.id}`, severity: 'critical', title: `${m.match_code} is ${m.match_status}`, message: m.status_reason || 'Needs an admin: check the broadcast and replay mapping.' });
      } else if (m.match_status === 'UPCOMING') {
        alerts.push({ ...base, key: `match.not-live.${m.id}`, severity: 'warning', title: `${m.match_code} should have started but is not live`, message: m.has_broadcast ? 'The linked broadcast is not live on YouTube. Check the encoder, or confirm live manually.' : 'No YouTube broadcast is linked. Link it, or confirm live manually.' });
      } else if (m.match_status === 'LIVE') {
        alerts.push({ ...base, key: `match.no-broadcast.${m.id}`, severity: 'warning', title: `${m.match_code} is LIVE without a broadcast`, message: 'Visitors see no player. Link the YouTube broadcast.' });
      } else {
        alerts.push({ ...base, key: `match.replay-stuck.${m.id}`, severity: 'warning', title: `${m.match_code} replay not ready after ${stuckHours} h`, message: `Still ${m.match_status} since ${m.status_changed_at.toISOString()}. See the Replays page (Processing / Blocked).` });
      }
    }
    return alerts;
  },

  async 'replay.'() {
    const { rows } = await query(
      `SELECT COUNT(*) FILTER (WHERE match_id IS NULL AND check_status <> 'ignored' AND created_at < NOW() - INTERVAL '30 minutes')::int AS unmatched,
              COUNT(*) FILTER (WHERE match_id IS NOT NULL AND check_status = 'blocked')::int AS blocked
         FROM match_videos`,
    );
    const alerts = [];
    if (rows[0].unmatched) {
      alerts.push({ key: 'replay.unmatched', severity: 'warning', category: 'replay', title: `${rows[0].unmatched} unmatched video(s) need mapping`, message: 'Open Replays → Unmatched and map them to a match or ignore them.' });
    }
    if (rows[0].blocked) {
      alerts.push({ key: 'replay.blocked', severity: 'warning', category: 'replay', title: `${rows[0].blocked} replay(s) blocked on YouTube`, message: 'Private or embedding disabled. Fix it in YouTube Studio; it is published automatically afterwards.' });
    }
    return alerts;
  },
};

/** Worker health from the in-process scheduler (no database needed). */
const jobAlerts = () => {
  if (!env.jobs.enabled) return [];
  const alerts = [];
  for (const j of getJobsStatus()) {
    if (j.name === HEALTH_CHECK_JOB) continue;
    if (j.consecutive_failures >= 3) {
      alerts.push({ key: `job.${j.name}`, severity: 'critical', category: 'job', title: `Job "${j.name}" failed ${j.consecutive_failures} times in a row`, message: j.last_error });
    } else if (j.scheduled && j.last_started_at && Date.now() - new Date(j.last_started_at).getTime() > Math.max(3 * j.interval_seconds * 1000, 10 * MIN)) {
      alerts.push({ key: `job.${j.name}`, severity: 'warning', category: 'job', title: `Job "${j.name}" has not run since ${new Date(j.last_started_at).toISOString()}`, message: j.running ? 'It is still running: it may be stuck.' : 'The scheduler may have stopped. Restart the API.' });
    }
  }
  return alerts;
};

export const HEALTH_CHECK_JOB = 'health-check';

/** Job: evaluate every rule and sync the alert list. */
export const runHealthCheck = async () => {
  const result = { raised: 0, resolved: 0, errors: [] };
  const add = (r) => {
    result.raised += r.raised;
    result.resolved += r.resolved;
  };
  for (const [prefix, rule] of Object.entries(RULES)) {
    try {
      add(await syncAlerts([prefix], await rule()));
    } catch (err) {
      result.errors.push(`${prefix}: ${err.message}`);
    }
  }
  add(await syncAlerts(['job.'], jobAlerts()));
  const s = await alertSummary();
  return { ...result, open: s.open, critical: s.critical };
};

// ------------------------------------------------------------ detailed health report

const timed = async (fn) => {
  const t = Date.now();
  try {
    const value = await fn();
    return { ok: true, latency_ms: Date.now() - t, value };
  } catch (err) {
    return { ok: false, latency_ms: Date.now() - t, error: err.message };
  }
};

export const getHealth = async () => {
  const db = await timed(() => query('SELECT NOW() AS now, pg_database_size(current_database())::bigint AS size'));
  const [connections, queues, quota, alerts] = db.ok
    ? await Promise.all([
        query(`SELECT youtube_channel_title, status, push_expires_at FROM oauth_credentials ORDER BY id`).then((r) => r.rows),
        query(
          `SELECT COUNT(*) FILTER (WHERE match_id IS NOT NULL AND check_status IN ('pending','processing'))::int AS processing,
                  COUNT(*) FILTER (WHERE match_id IS NOT NULL AND check_status IN ('pending','processing','blocked','ready') AND next_check_at <= NOW())::int AS due_now,
                  COUNT(*) FILTER (WHERE match_id IS NOT NULL AND check_status = 'blocked')::int AS blocked,
                  COUNT(*) FILTER (WHERE match_id IS NOT NULL AND check_status = 'failed')::int AS failed,
                  COUNT(*) FILTER (WHERE match_id IS NULL AND check_status <> 'ignored')::int AS unmatched
             FROM match_videos`,
        ).then((r) => r.rows[0]),
        getQuotaState(),
        alertSummary(),
      ])
    : [[], null, null, null];

  const jobs = getJobsStatus().map((j) => ({
    name: j.name,
    interval_seconds: j.interval_seconds,
    running: j.running,
    runs: j.runs,
    last_started_at: j.last_started_at,
    last_success_at: j.last_success_at,
    last_error: j.last_error,
    consecutive_failures: j.consecutive_failures,
    healthy: j.consecutive_failures < 3 && !j.last_error,
  }));

  const youtubeOk = env.google.isConfigured && connections.some((c) => c.status === 'active');
  let status = 'ok';
  if (!db.ok) status = 'down';
  else if (!youtubeOk || jobs.some((j) => !j.healthy) || ['critical', 'exhausted'].includes(quota?.level) || alerts?.critical) status = 'degraded';

  return {
    status,
    checked_at: new Date(),
    server: {
      node: process.version,
      env: env.nodeEnv,
      started_at: startedAt,
      uptime_seconds: Math.round(process.uptime()),
      memory_mb: Math.round(process.memoryUsage().rss / 1048576),
      host_load: os.loadavg()[0],
    },
    database: { ok: db.ok, latency_ms: db.latency_ms, error: db.error, size_mb: db.ok ? Math.round(Number(db.value.rows[0].size) / 1048576) : null },
    youtube: { configured: env.google.isConfigured, connections, push_enabled: env.push.enabled },
    jobs: { enabled: env.jobs.enabled, list: jobs },
    queues,
    quota,
    alerts,
  };
};
