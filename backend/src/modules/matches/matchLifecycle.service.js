/**
 * Match status lifecycle (SRS section 5).
 *
 *   UPCOMING -> LIVE -> ENDED -> REPLAY_PROCESSING -> REPLAY_AVAILABLE
 *
 * Automatic transitions (from YouTube) only ever move forward. FAILED / UNMATCHED
 * set by an admin are never overridden automatically. Every change is audited.
 */
import { query } from '../../config/db.js';
import ApiError from '../../utils/ApiError.js';
import { logAudit } from '../audit/audit.service.js';
import { MATCH_STATUS as S } from './match.constants.js';

/** Allowed "from" states for each automatic transition target. */
const AUTO_FROM = {
  [S.LIVE]: [S.UPCOMING],
  [S.ENDED]: [S.UPCOMING, S.LIVE],
  [S.REPLAY_PROCESSING]: [S.UPCOMING, S.LIVE, S.ENDED],
  [S.REPLAY_AVAILABLE]: [S.UPCOMING, S.LIVE, S.ENDED, S.REPLAY_PROCESSING],
  [S.FAILED]: [S.UPCOMING, S.LIVE],
};

/** Allowed "from" states for operator/admin actions (live confirm, end confirm). */
const MANUAL_FROM = {
  [S.LIVE]: [S.UPCOMING, S.FAILED, S.ENDED],
  [S.ENDED]: [S.LIVE],
};

/** YouTube liveBroadcast lifeCycleStatus -> match status (null = no change). */
export const statusFromLifecycle = (lifeCycleStatus) => {
  switch (lifeCycleStatus) {
    case 'liveStarting':
    case 'live':
      return S.LIVE;
    case 'complete':
      return S.ENDED;
    case 'revoked':
      return S.FAILED;
    default:
      return null; // created, ready, testStarting, testing
  }
};

/**
 * Atomically move a match to `to` if it is currently in one of `from`.
 * Returns { changed, from, to }.
 */
const transition = async (matchId, to, from, { reason = null, req = null, action, db = { query } }) => {
  const { rows } = await db.query(
    `WITH old AS (SELECT id, match_status AS old_status FROM matches WHERE id = $1 FOR UPDATE)
     UPDATE matches m SET match_status = $2, status_reason = $3, status_changed_at = NOW()
       FROM old
      WHERE m.id = old.id AND old.old_status = ANY($4)
      RETURNING old.old_status`,
    [matchId, to, reason, from],
  );
  if (!rows[0]) return { changed: false, to };
  await logAudit(
    { req, action, entityType: 'match', entityId: matchId, oldValues: { match_status: rows[0].old_status }, newValues: { match_status: to, reason } },
    db,
  );
  return { changed: true, from: rows[0].old_status, to };
};

/** Automatic transition driven by YouTube data (worker / refresh). */
export const autoTransition = (matchId, to, reason, db) => {
  const from = AUTO_FROM[to];
  if (!from) return { changed: false, to };
  return transition(matchId, to, from, { reason, action: 'match.status_auto', db });
};

/**
 * The published replay was withdrawn (made private, embedding disabled, unpublished
 * or unlinked by an admin): the match page must stop showing it.
 * This is the only automatic step backwards and it is audited like the others.
 */
export const demoteReplay = (matchId, reason, db) =>
  transition(matchId, S.REPLAY_PROCESSING, [S.REPLAY_AVAILABLE], { reason, action: 'match.replay_withdrawn', db });

/** The replay can never become ready (upload failed / rejected / deleted / timed out). */
export const failReplay = (matchId, reason, db) =>
  transition(matchId, S.FAILED, [S.ENDED, S.REPLAY_PROCESSING, S.REPLAY_AVAILABLE], { reason, action: 'match.replay_failed', db });

/**
 * An admin retries a failed replay: FAILED -> ENDED so the next readiness check
 * can move the match forward again (automatic transitions never leave FAILED).
 */
export const reopenForReplayRetry = (req, matchId) =>
  transition(matchId, S.ENDED, [S.FAILED], { req, reason: `Replay retry by ${req.user.name}`, action: 'match.replay_retry' });

/** Apply a primary broadcast's YouTube lifecycle to its match. */
export const applyBroadcastLifecycle = async (matchId, lifeCycleStatus, db) => {
  const to = statusFromLifecycle(lifeCycleStatus);
  if (!to) return { changed: false, to: null };
  const reason = to === S.FAILED ? 'YouTube broadcast was revoked' : null;
  return autoTransition(matchId, to, reason, db);
};

/** Operator/admin confirms the match is live (SRS step 4, FR-06). */
export const confirmLive = async (req, match) => {
  const { rows } = await query(
    `SELECT youtube_video_id, youtube_broadcast_id FROM match_broadcasts WHERE match_id = $1 AND is_primary`,
    [match.id],
  );
  if (!rows[0]?.youtube_video_id) {
    throw ApiError.badRequest('Link the YouTube broadcast for this match before confirming it is live.');
  }
  const result = await transition(match.id, S.LIVE, MANUAL_FROM[S.LIVE], {
    req,
    action: 'match.live_confirm',
    reason: `Live confirmed by ${req.user.name}`,
  });
  if (!result.changed) throw ApiError.badRequest(`A match in state ${match.match_status} cannot be confirmed live.`);
  return result;
};

/** Operator/admin confirms the broadcast has ended (used when YouTube is not connected). */
export const confirmEnded = async (req, match) => {
  const result = await transition(match.id, S.ENDED, MANUAL_FROM[S.ENDED], {
    req,
    action: 'match.end_confirm',
    reason: `End confirmed by ${req.user.name}`,
  });
  if (!result.changed) throw ApiError.badRequest('Only a live match can be marked as ended.');
  return result;
};
