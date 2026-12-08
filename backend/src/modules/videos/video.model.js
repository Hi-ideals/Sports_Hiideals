import { query } from '../../config/db.js';

const SELECT = `
  SELECT mv.*, m.match_code, u.name AS linked_by_name
    FROM match_videos mv
    LEFT JOIN matches m ON m.id = mv.match_id
    LEFT JOIN users u ON u.id = mv.linked_by`;

const PUBLIC_SELECT = `
  SELECT id, match_id, youtube_video_id, video_type, title, description, thumbnail_url, duration_seconds, published_at
    FROM match_videos`;

export const findByMatch = async (matchId) =>
  (await query(`${SELECT} WHERE mv.match_id = $1 ORDER BY mv.video_type, mv.created_at`, [matchId])).rows;

export const findPublishedByMatch = async (matchId) =>
  (
    await query(
      `${PUBLIC_SELECT} WHERE match_id = $1 AND is_published ORDER BY video_type, published_at`,
      [matchId],
    )
  ).rows;

export const findById = async (id) => (await query(`${SELECT} WHERE mv.id = $1`, [id])).rows[0];

export const findByYoutubeId = async (videoId) =>
  (await query(`${SELECT} WHERE mv.youtube_video_id = $1`, [videoId])).rows[0];

const COLUMNS = [
  'match_id',
  'tournament_id',
  'youtube_video_id',
  'video_type',
  'title',
  'description',
  'thumbnail_url',
  'duration_seconds',
  'privacy_status',
  'embeddable',
  'upload_status',
  'processing_status',
  'live_broadcast_content',
  'block_reason',
  'last_checked_at',
  'raw_snapshot',
  'source',
  'linked_by',
];

/**
 * Idempotent upsert keyed by youtube_video_id.
 * Only claims a row that is unmatched (match_id IS NULL) or already on the same match.
 */
export const upsert = async (v) => {
  const values = COLUMNS.map((c) => (c === 'raw_snapshot' && v[c] ? JSON.stringify(v[c]) : (v[c] ?? null)));
  const placeholders = COLUMNS.map((_, i) => `$${i + 1}`).join(', ');
  const updates = COLUMNS.filter((c) => c !== 'youtube_video_id')
    .map((c) =>
      ['match_id', 'tournament_id', 'video_type', 'block_reason', 'source', 'linked_by'].includes(c)
        ? `${c} = EXCLUDED.${c}`
        : `${c} = COALESCE(EXCLUDED.${c}, match_videos.${c})`,
    )
    .join(', ');
  const { rows } = await query(
    `INSERT INTO match_videos (${COLUMNS.join(', ')}) VALUES (${placeholders})
     ON CONFLICT (youtube_video_id) DO UPDATE SET ${updates}
     WHERE match_videos.match_id IS NULL OR match_videos.match_id = EXCLUDED.match_id
     RETURNING id`,
    values,
  );
  return rows[0];
};

/** Unlink from its match: it goes back to the unmatched queue and is never public. */
export const unlink = (id, db = { query }) =>
  db.query(
    `UPDATE match_videos SET match_id = NULL, is_published = FALSE, published_at = NULL, admin_locked = TRUE,
            check_status = 'pending', next_check_at = NULL, block_reason = 'Unlinked from match by admin' WHERE id = $1`,
    [id],
  );
