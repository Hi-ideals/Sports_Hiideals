/** SQL for replay discovery, readiness checks and the admin replay queues. */
import { query } from '../../config/db.js';

const run = (db) => db ?? { query };

// ------------------------------------------------------------ discovery

/** Which of these YouTube video IDs are already stored (any state)? */
export const findKnown = async (videoIds) => {
  if (!videoIds.length) return [];
  return (
    await query(
      `SELECT id, youtube_video_id, match_id, check_status, admin_locked FROM match_videos WHERE youtube_video_id = ANY($1)`,
      [videoIds],
    )
  ).rows;
};

/** Matches whose primary broadcast has this video/broadcast ID. */
export const findMatchesByBroadcastVideo = async (videoIds) => {
  if (!videoIds.length) return [];
  return (
    await query(
      `SELECT mb.youtube_video_id, mb.youtube_broadcast_id, m.id AS match_id, m.tournament_id, m.match_code
         FROM match_broadcasts mb JOIN matches m ON m.id = mb.match_id
        WHERE mb.youtube_video_id = ANY($1) OR mb.youtube_broadcast_id = ANY($1)`,
      [videoIds],
    )
  ).rows;
};

export const findMatchesByCode = async (codes) => {
  if (!codes.length) return [];
  return (
    await query(`SELECT id AS match_id, tournament_id, match_code FROM matches WHERE match_code = ANY($1)`, [codes])
  ).rows;
};

/** Tournaments a discovered video could belong to (not drafts / archived). */
export const findScanTournaments = async () =>
  (
    await query(
      `SELECT id, name, code_prefix, start_date, end_date, youtube_channel_id, youtube_playlist_id
         FROM tournaments WHERE status IN ('upcoming', 'ongoing', 'completed') ORDER BY start_date NULLS LAST`,
    )
  ).rows;

/**
 * Store a newly discovered video. Never touches an existing row (idempotent):
 * mapping changes on existing rows go through claimUnmatched().
 */
export const insertDiscovered = async (v) =>
  (
    await query(
      `INSERT INTO match_videos
         (match_id, tournament_id, youtube_video_id, video_type, title, description, thumbnail_url,
          duration_seconds, privacy_status, embeddable, upload_status, processing_status, live_broadcast_content,
          was_live_stream, youtube_published_at, last_checked_at, raw_snapshot, source, check_status, next_check_at, block_reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,NOW(),$16,'discovered',$17,$18,$19)
       ON CONFLICT (youtube_video_id) DO NOTHING
       RETURNING id`,
      [
        v.match_id ?? null,
        v.tournament_id ?? null,
        v.youtube_video_id,
        v.video_type,
        v.title,
        v.description,
        v.thumbnail_url,
        v.duration_seconds,
        v.privacy_status,
        v.embeddable,
        v.upload_status,
        v.processing_status,
        v.live_broadcast_content,
        Boolean(v.was_live_stream),
        v.youtube_published_at,
        v.raw_snapshot ? JSON.stringify(v.raw_snapshot) : null,
        v.check_status,
        v.match_id ? new Date() : null, // mapped videos are checked by the archive worker right away
        v.block_reason ?? null,
      ],
    )
  ).rows[0];

/** Map an unmatched, never-touched-by-an-admin row once its title gains a known match code. */
export const claimUnmatched = async (youtubeVideoId, matchId, tournamentId, videoType) =>
  (
    await query(
      `UPDATE match_videos
          SET match_id = $2, tournament_id = $3, video_type = $4, check_status = 'pending',
              next_check_at = NOW(), check_attempts = 0, block_reason = NULL
        WHERE youtube_video_id = $1 AND match_id IS NULL AND NOT admin_locked
        RETURNING id`,
      [youtubeVideoId, matchId, tournamentId, videoType],
    )
  ).rows[0];

/**
 * Make sure the primary broadcast of every finished match has a full_replay row
 * so the archive worker starts checking it. Idempotent.
 */
export const seedBroadcastReplays = async () =>
  (
    await query(
      `INSERT INTO match_videos (match_id, tournament_id, youtube_video_id, video_type, title,
                                 was_live_stream, source, check_status, next_check_at)
       SELECT m.id, m.tournament_id, mb.youtube_video_id, 'full_replay', mb.title,
              TRUE, 'discovered', 'pending', NOW()
         FROM matches m
         JOIN match_broadcasts mb ON mb.match_id = m.id AND mb.is_primary
        WHERE m.match_status IN ('ENDED', 'REPLAY_PROCESSING')
          AND mb.youtube_video_id IS NOT NULL
       ON CONFLICT (youtube_video_id) DO NOTHING
       RETURNING id, match_id`,
    )
  ).rows;

// ------------------------------------------------------------ archive checks

/** Videos linked to a match whose next check is due. */
export const findDue = async (limit = 200) =>
  (
    await query(
      `SELECT mv.*, m.match_code, m.match_status, t.youtube_channel_id AS tournament_channel_id
         FROM match_videos mv
         JOIN matches m ON m.id = mv.match_id
         LEFT JOIN tournaments t ON t.id = mv.tournament_id
        WHERE mv.check_status IN ('pending', 'processing', 'blocked', 'ready')
          AND mv.next_check_at IS NOT NULL AND mv.next_check_at <= NOW()
        ORDER BY mv.next_check_at
        LIMIT $1`,
      [limit],
    )
  ).rows;

/** Same shape as findDue, for specific rows (push notifications, "check now"). */
export const findForCheck = async (ids) =>
  (
    await query(
      `SELECT mv.*, m.match_code, m.match_status, t.youtube_channel_id AS tournament_channel_id
         FROM match_videos mv
         JOIN matches m ON m.id = mv.match_id
         LEFT JOIN tournaments t ON t.id = mv.tournament_id
        WHERE mv.id = ANY($1) AND mv.check_status <> 'ignored'`,
      [ids],
    )
  ).rows;

/** Write the result of one readiness check. */
export const saveCheck = (id, c, db) =>
  run(db).query(
    `UPDATE match_videos SET
       title = COALESCE($2, title), description = COALESCE($3, description), thumbnail_url = COALESCE($4, thumbnail_url),
       duration_seconds = $5, privacy_status = $6, embeddable = $7, upload_status = $8, processing_status = $9,
       live_broadcast_content = $10, was_live_stream = was_live_stream OR $11,
       youtube_published_at = COALESCE($12, youtube_published_at),
       raw_snapshot = COALESCE($13, raw_snapshot),
       last_checked_at = NOW(),
       check_status = $14, check_attempts = $15, next_check_at = $16,
       block_reason = $17, last_error = $18,
       is_published = $19,
       published_at = CASE WHEN $19 THEN COALESCE(published_at, NOW()) ELSE NULL END
     WHERE id = $1`,
    [
      id,
      c.title ?? null,
      c.description ?? null,
      c.thumbnail_url ?? null,
      c.duration_seconds ?? null,
      c.privacy_status ?? null,
      c.embeddable ?? null,
      c.upload_status ?? null,
      c.processing_status ?? null,
      c.live_broadcast_content ?? null,
      Boolean(c.was_live_stream),
      c.youtube_published_at ?? null,
      c.raw_snapshot ? JSON.stringify(c.raw_snapshot) : null,
      c.check_status,
      c.check_attempts,
      c.next_check_at,
      c.block_reason ?? null,
      c.last_error ?? null,
      Boolean(c.is_published),
    ],
  );

/** Video not returned by YouTube (deleted, or no longer visible to the channel). */
export const saveMissing = (id, { check_status, check_attempts, next_check_at, reason }, db) =>
  run(db).query(
    `UPDATE match_videos SET last_checked_at = NOW(), check_status = $2, check_attempts = $3, next_check_at = $4,
            block_reason = $5, last_error = $5, is_published = FALSE, published_at = NULL
      WHERE id = $1`,
    [id, check_status, check_attempts, next_check_at, reason],
  );

/** API error while checking: try again later without counting it as a failed attempt. */
export const postpone = (ids, minutes, error) =>
  query(
    `UPDATE match_videos SET next_check_at = NOW() + ($2 || ' minutes')::interval, last_error = $3 WHERE id = ANY($1)`,
    [ids, String(minutes), error],
  );

/** Is another full replay of this match published (so the match keeps its replay)? */
export const hasOtherPublishedReplay = async (matchId, exceptId, db) =>
  (
    await run(db).query(
      `SELECT 1 FROM match_videos WHERE match_id = $1 AND id <> $2 AND is_published AND video_type = 'full_replay' LIMIT 1`,
      [matchId, exceptId],
    )
  ).rowCount > 0;

// ------------------------------------------------------------ admin actions

/** After an admin link / refresh / retry: check it again from scratch. */
export const resetForCheck = (id, { adminLocked = true, autoPublish, wasLive, youtubePublishedAt } = {}, db) =>
  run(db).query(
    `UPDATE match_videos SET check_status = 'pending', check_attempts = 0, next_check_at = NOW(), last_error = NULL,
            admin_locked = admin_locked OR $2,
            auto_publish = COALESCE($3, auto_publish),
            was_live_stream = was_live_stream OR COALESCE($4, FALSE),
            youtube_published_at = COALESCE($5, youtube_published_at)
      WHERE id = $1`,
    [id, adminLocked, autoPublish ?? null, wasLive ?? null, youtubePublishedAt ?? null],
  );

export const unpublish = (id, reason, db) =>
  run(db).query(
    `UPDATE match_videos SET auto_publish = FALSE, is_published = FALSE, published_at = NULL, block_reason = $2 WHERE id = $1`,
    [id, reason],
  );

export const setIgnored = (id, ignored) =>
  query(
    `UPDATE match_videos SET check_status = $2, admin_locked = TRUE, next_check_at = NULL WHERE id = $1 AND match_id IS NULL`,
    [id, ignored ? 'ignored' : 'pending'],
  );

// ------------------------------------------------------------ queues

/** Admin queue -> SQL condition. */
export const QUEUES = {
  processing: `mv.match_id IS NOT NULL AND mv.check_status IN ('pending', 'processing')`,
  blocked: `mv.match_id IS NOT NULL AND (mv.check_status = 'blocked' OR (mv.check_status = 'ready' AND NOT mv.is_published))`,
  failed: `mv.match_id IS NOT NULL AND mv.check_status = 'failed'`,
  published: `mv.is_published`,
  unmatched: `mv.match_id IS NULL AND mv.check_status <> 'ignored'`,
  ignored: `mv.match_id IS NULL AND mv.check_status = 'ignored'`,
};

export const queueCounts = async () => {
  const cols = Object.entries(QUEUES)
    .map(([k, cond]) => `COUNT(*) FILTER (WHERE ${cond})::int AS ${k}`)
    .join(', ');
  return (await query(`SELECT ${cols} FROM match_videos mv`)).rows[0];
};

export const listQueue = async ({ queue, tournamentId, search, limit, offset }) => {
  const where = [QUEUES[queue]];
  const params = [];
  if (tournamentId) {
    params.push(tournamentId);
    where.push(`mv.tournament_id = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    where.push(`(mv.title ILIKE $${params.length} OR mv.youtube_video_id ILIKE $${params.length} OR m.match_code ILIKE $${params.length})`);
  }
  const whereSql = where.join(' AND ');
  const total = (
    await query(`SELECT COUNT(*)::int AS n FROM match_videos mv LEFT JOIN matches m ON m.id = mv.match_id WHERE ${whereSql}`, params)
  ).rows[0].n;
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT mv.id, mv.match_id, mv.tournament_id, mv.youtube_video_id, mv.video_type, mv.title, mv.thumbnail_url,
            mv.duration_seconds, mv.privacy_status, mv.embeddable, mv.upload_status, mv.processing_status,
            mv.live_broadcast_content, mv.is_published, mv.published_at, mv.block_reason, mv.check_status,
            mv.check_attempts, mv.last_checked_at, mv.next_check_at, mv.auto_publish, mv.admin_locked,
            mv.was_live_stream, mv.youtube_published_at, mv.last_error, mv.source, mv.created_at,
            m.match_code, m.match_status, t.name AS tournament_name, t.code_prefix
       FROM match_videos mv
       LEFT JOIN matches m ON m.id = mv.match_id
       LEFT JOIN tournaments t ON t.id = mv.tournament_id
      WHERE ${whereSql}
      ORDER BY COALESCE(mv.youtube_published_at, mv.created_at) DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { rows, total };
};

// ------------------------------------------------------------ uploads playlist cache

export const saveUploadsPlaylist = (credentialId, playlistId) =>
  query('UPDATE oauth_credentials SET uploads_playlist_id = $2 WHERE id = $1', [credentialId, playlistId]);
