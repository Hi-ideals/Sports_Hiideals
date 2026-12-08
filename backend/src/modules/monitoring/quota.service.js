/**
 * YouTube Data API quota tracking (FR-16, NFR "monitor quota").
 *
 * Every API call is counted per Pacific-time day (YouTube resets the quota at
 * midnight PT). The budget protects live telecasts first:
 *   ok        < 80 %   everything runs
 *   warning   >= 80 %  alert raised
 *   critical  >= 95 %  replay discovery pauses; live monitor, replay checks and admin actions continue
 *   exhausted >= 100 % or YouTube said quotaExceeded: no more calls until the reset
 */
import env from '../../config/env.js';
import { query } from '../../config/db.js';

/** Units per call for the methods this app uses (YouTube Data API v3 cost table). */
export const UNIT_COST = { videos: 1, playlistItems: 1, liveBroadcasts: 1, channels: 1, playlists: 1, search: 100 };
export const costOf = (resource) => UNIT_COST[resource] ?? 1;

const PT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
/** YYYY-MM-DD in Pacific time. */
export const quotaDay = (date = new Date()) => PT.format(date);

/** Next midnight Pacific time, as a Date. */
export const nextReset = (now = new Date()) => {
  // Pacific midnight is always a whole UTC hour (07:00 or 08:00 UTC): walk whole hours.
  const day = quotaDay(now);
  const hour = Math.floor(now.getTime() / 3600000) * 3600000;
  for (let h = 1; h <= 26; h += 1) {
    const t = new Date(hour + h * 3600000);
    if (quotaDay(t) !== day) return t;
  }
  return new Date(hour + 24 * 3600000);
};

// In-memory view of today's usage, refreshed from the database so several API
// processes see roughly the same number.
const state = { day: null, used: 0, loadedAt: 0, exhaustedDay: null };
const REFRESH_MS = 30000;

const refresh = async () => {
  const day = quotaDay();
  if (state.day === day && Date.now() - state.loadedAt < REFRESH_MS) return;
  const { rows } = await query('SELECT COALESCE(SUM(units), 0)::int AS used FROM youtube_quota_usage WHERE day = $1', [day]);
  state.day = day;
  state.used = rows[0].used;
  state.loadedAt = Date.now();
};

export const levelFor = (used, limit, exhausted = false) => {
  if (exhausted || used >= limit) return 'exhausted';
  const pct = (used / limit) * 100;
  if (pct >= 95) return 'critical';
  if (pct >= 80) return 'warning';
  return 'ok';
};

export const getQuotaState = async () => {
  await refresh();
  const limit = env.youtube.dailyQuota;
  const exhausted = state.exhaustedDay === state.day;
  return {
    day: state.day,
    used: state.used,
    limit,
    remaining: Math.max(0, limit - state.used),
    percent: Math.round((state.used / limit) * 1000) / 10,
    level: levelFor(state.used, limit, exhausted),
    resets_at: nextReset(),
  };
};

/** Throws a 429-style error when no YouTube call may be made right now. */
export const assertQuotaAvailable = async (resource) => {
  const s = await getQuotaState();
  if (s.level === 'exhausted' || s.remaining < costOf(resource)) {
    const err = new Error(`YouTube API daily quota is used up (${s.used}/${s.limit}). Calls resume after ${s.resets_at.toISOString()}.`);
    err.status = 429;
    err.quota = true;
    throw err;
  }
};

/** Count one call. Never throws: quota accounting must not break the request. */
export const recordCall = (resource, { ok = true } = {}) => {
  const units = costOf(resource);
  const day = quotaDay();
  if (state.day === day) state.used += units;
  query(
    `INSERT INTO youtube_quota_usage (day, resource, calls, units, errors) VALUES ($1, $2, 1, $3, $4)
     ON CONFLICT (day, resource) DO UPDATE SET calls = youtube_quota_usage.calls + 1,
       units = youtube_quota_usage.units + EXCLUDED.units, errors = youtube_quota_usage.errors + EXCLUDED.errors, updated_at = NOW()`,
    [day, resource, units, ok ? 0 : 1],
  ).catch((err) => console.error('[quota] could not record call:', err.message));
};

/** YouTube itself answered quotaExceeded: stop calling until the reset. */
export const markExhausted = () => {
  state.exhaustedDay = quotaDay();
};

/** Daily totals for the last `days` days (for the monitoring chart). */
export const quotaHistory = async (days = 14) => {
  const { rows } = await query(
    `SELECT day::text AS day, SUM(units)::int AS units, SUM(calls)::int AS calls, SUM(errors)::int AS errors,
            jsonb_object_agg(resource, units) AS by_resource
       FROM youtube_quota_usage
      WHERE day > (NOW() AT TIME ZONE 'America/Los_Angeles')::date - $1::int
      GROUP BY day ORDER BY day`,
    [days],
  );
  return rows;
};

/** For tests. */
export const _resetQuotaCache = () => {
  Object.assign(state, { day: null, used: 0, loadedAt: 0, exhaustedDay: null });
};
