import { query } from '../../config/db.js';

const SELECT = `
  SELECT mb.*, u.name AS linked_by_name, m.match_code
    FROM match_broadcasts mb
    JOIN matches m ON m.id = mb.match_id
    LEFT JOIN users u ON u.id = mb.linked_by`;

export const findByMatch = async (matchId) =>
  (await query(`${SELECT} WHERE mb.match_id = $1 ORDER BY mb.is_primary DESC, mb.created_at DESC`, [matchId])).rows;

export const findByBroadcastId = async (broadcastId, db = { query }) =>
  (await db.query(`${SELECT} WHERE mb.youtube_broadcast_id = $1`, [broadcastId])).rows[0];

export const demoteOthers = (matchId, keepBroadcastId, db) =>
  db.query(
    'UPDATE match_broadcasts SET is_primary = FALSE WHERE match_id = $1 AND youtube_broadcast_id <> $2 AND is_primary',
    [matchId, keepBroadcastId],
  );

/**
 * Idempotent insert/update keyed by youtube_broadcast_id.
 * Never moves a broadcast that belongs to another match (returns undefined in that case).
 */
export const upsert = async (b, db = { query }) =>
  (
    await db.query(
      `INSERT INTO match_broadcasts
         (match_id, youtube_broadcast_id, youtube_stream_id, youtube_video_id, broadcast_status, title, privacy_status,
          scheduled_start, actual_start, actual_end, is_primary, source, linked_by, last_checked_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       ON CONFLICT (youtube_broadcast_id) DO UPDATE SET
         youtube_stream_id = COALESCE(EXCLUDED.youtube_stream_id, match_broadcasts.youtube_stream_id),
         youtube_video_id  = COALESCE(EXCLUDED.youtube_video_id,  match_broadcasts.youtube_video_id),
         broadcast_status  = COALESCE(EXCLUDED.broadcast_status,  match_broadcasts.broadcast_status),
         title             = COALESCE(EXCLUDED.title,             match_broadcasts.title),
         privacy_status    = COALESCE(EXCLUDED.privacy_status,    match_broadcasts.privacy_status),
         scheduled_start   = COALESCE(EXCLUDED.scheduled_start,   match_broadcasts.scheduled_start),
         actual_start      = COALESCE(EXCLUDED.actual_start,      match_broadcasts.actual_start),
         actual_end        = COALESCE(EXCLUDED.actual_end,        match_broadcasts.actual_end),
         is_primary        = EXCLUDED.is_primary OR match_broadcasts.is_primary,
         source            = CASE WHEN EXCLUDED.source = 'verified' THEN 'verified' ELSE match_broadcasts.source END,
         last_checked_at   = COALESCE(EXCLUDED.last_checked_at,   match_broadcasts.last_checked_at)
       WHERE match_broadcasts.match_id = EXCLUDED.match_id
       RETURNING id`,
      [
        b.match_id,
        b.youtube_broadcast_id,
        b.youtube_stream_id ?? null,
        b.youtube_video_id ?? null,
        b.broadcast_status ?? null,
        b.title ?? null,
        b.privacy_status ?? null,
        b.scheduled_start ?? null,
        b.actual_start ?? null,
        b.actual_end ?? null,
        b.is_primary,
        b.source,
        b.linked_by ?? null,
        b.last_checked_at ?? null,
      ],
    )
  ).rows[0];

/** Store the latest lifecycle data read from YouTube (worker). */
export const updateFromYoutube = (id, d, db = { query }) =>
  db.query(
    `UPDATE match_broadcasts SET
       broadcast_status  = $2,
       title             = COALESCE($3, title),
       privacy_status    = COALESCE($4, privacy_status),
       youtube_stream_id = COALESCE($5, youtube_stream_id),
       scheduled_start   = COALESCE($6, scheduled_start),
       actual_start      = COALESCE($7, actual_start),
       actual_end        = COALESCE($8, actual_end),
       last_checked_at   = NOW()
     WHERE id = $1`,
    [id, d.broadcast_status, d.title, d.privacy_status, d.youtube_stream_id, d.scheduled_start, d.actual_start, d.actual_end],
  );

export const touchChecked = (ids) =>
  query('UPDATE match_broadcasts SET last_checked_at = NOW() WHERE id = ANY($1)', [ids]);

/**
 * Primary broadcasts whose match needs live monitoring:
 * LIVE matches, and UPCOMING matches from 12h before to `lookaheadHours` after now.
 */
export const findMonitorCandidates = async (lookaheadHours) =>
  (
    await query(
      `SELECT mb.id, mb.match_id, mb.youtube_broadcast_id, mb.broadcast_status,
              m.match_code, m.match_status, m.tournament_id, t.youtube_channel_id
         FROM match_broadcasts mb
         JOIN matches m ON m.id = mb.match_id
         JOIN tournaments t ON t.id = m.tournament_id
        WHERE mb.is_primary
          AND (m.match_status = 'LIVE'
               OR (m.match_status = 'UPCOMING'
                   AND m.scheduled_at BETWEEN NOW() - INTERVAL '12 hours' AND NOW() + make_interval(hours => $1)))`,
      [lookaheadHours],
    )
  ).rows;

export const setPrimary =(id, db) => db.query('UPDATE match_broadcasts SET is_primary = TRUE WHERE id = $1', [id]);

export const remove = (id) => query('DELETE FROM match_broadcasts WHERE id = $1', [id]);
