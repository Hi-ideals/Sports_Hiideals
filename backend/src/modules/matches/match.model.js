import { query } from '../../config/db.js';
import { buildUpdateSet } from '../../utils/helpers.js';

const SELECT = `
  SELECT m.*,
         t.name AS tournament_name, t.slug AS tournament_slug, t.code_prefix, t.status AS tournament_status,
         json_build_object('id', ta.id, 'name', ta.name, 'short_name', ta.short_name, 'logo_url', ta.logo_url) AS team_a,
         json_build_object('id', tb.id, 'name', tb.name, 'short_name', tb.short_name, 'logo_url', tb.logo_url) AS team_b,
         (SELECT COUNT(*) FROM match_broadcasts mb WHERE mb.match_id = m.id)::int AS broadcast_count,
         (SELECT COUNT(*) FROM match_videos     mv WHERE mv.match_id = m.id)::int AS video_count,
         pb.primary_broadcast, sc.scorecard, rp.replay
    FROM matches m
    JOIN tournaments t ON t.id = m.tournament_id
    JOIN teams ta ON ta.id = m.team_a_id
    JOIN teams tb ON tb.id = m.team_b_id
    LEFT JOIN LATERAL (
      SELECT json_build_object(
               'youtube_broadcast_id', mb.youtube_broadcast_id, 'youtube_video_id', mb.youtube_video_id,
               'broadcast_status', mb.broadcast_status, 'privacy_status', mb.privacy_status,
               'source', mb.source, 'last_checked_at', mb.last_checked_at) AS primary_broadcast
        FROM match_broadcasts mb WHERE mb.match_id = m.id AND mb.is_primary LIMIT 1
    ) pb ON TRUE
    LEFT JOIN LATERAL (
      SELECT json_build_object('provider', s.provider, 'scorecard_url', s.scorecard_url,
                               'result_text', s.result_text, 'external_match_id', s.external_match_id) AS scorecard
        FROM match_scorecards s WHERE s.match_id = m.id
    ) sc ON TRUE
    LEFT JOIN LATERAL (
      SELECT json_build_object('youtube_video_id', v.youtube_video_id, 'title', v.title,
                               'thumbnail_url', v.thumbnail_url, 'duration_seconds', v.duration_seconds,
                               'published_at', v.published_at) AS replay
        FROM match_videos v
       WHERE v.match_id = m.id AND v.is_published AND v.video_type = 'full_replay'
       ORDER BY v.published_at DESC LIMIT 1
    ) rp ON TRUE`;

/**
 * filters: { tournament_id, statuses[], stage, team_id, search, from, to, includeDrafts, limit, offset }
 */
export const findAll = async (f) => {
  const where = [];
  const params = [];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };

  if (!f.includeDrafts) where.push(`t.status <> 'draft'`);
  if (f.tournament_id) add('m.tournament_id = ?', f.tournament_id);
  if (f.statuses?.length) add('m.match_status = ANY(?)', f.statuses);
  if (f.stage) add('m.stage = ?', f.stage);
  if (f.team_id) add('(m.team_a_id = ? OR m.team_b_id = ?)', f.team_id);
  if (f.from) add('m.scheduled_at >= ?', f.from);
  if (f.to) add('m.scheduled_at <= ?', f.to);
  if (f.search) add('(m.match_code ILIKE ? OR ta.name ILIKE ? OR tb.name ILIKE ?)', `%${f.search}%`);

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countSql = `SELECT COUNT(*)::int AS total FROM matches m
                      JOIN tournaments t ON t.id = m.tournament_id
                      JOIN teams ta ON ta.id = m.team_a_id
                      JOIN teams tb ON tb.id = m.team_b_id ${whereSql}`;
  const [{ rows: countRows }, { rows }] = await Promise.all([
    query(countSql, params),
    query(
      `${SELECT} ${whereSql} ORDER BY m.scheduled_at, m.match_number LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, f.limit, f.offset],
    ),
  ]);
  return { rows, total: countRows[0].total };
};

export const findById = async (id, db = { query }) => (await db.query(`${SELECT} WHERE m.id = $1`, [id])).rows[0];

export const findByCode = async (code) =>
  (await query(`${SELECT} WHERE m.match_code = $1`, [code.toUpperCase()])).rows[0];

export const nextMatchNumber = async (tournamentId, db = { query }) =>
  (
    await db.query('SELECT COALESCE(MAX(match_number), 0) + 1 AS n FROM matches WHERE tournament_id = $1', [
      tournamentId,
    ])
  ).rows[0].n;

export const insert = async (data, db = { query }) => {
  const { rows } = await db.query(
    `INSERT INTO matches (tournament_id, match_number, match_code, stage, team_a_id, team_b_id, scheduled_at, venue)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [
      data.tournament_id,
      data.match_number,
      data.match_code,
      data.stage,
      data.team_a_id,
      data.team_b_id,
      data.scheduled_at,
      data.venue ?? null,
    ],
  );
  return rows[0].id;
};

export const update = async (id, fields, db = { query }) => {
  const { clause, values, nextIndex } = buildUpdateSet(fields);
  await db.query(`UPDATE matches SET ${clause} WHERE id = $${nextIndex}`, [...values, id]);
};

export const remove = (id) => query('DELETE FROM matches WHERE id = $1', [id]);

export const upsertScorecard = async (matchId, s) =>
  query(
    `INSERT INTO match_scorecards (match_id, provider, external_match_id, scorecard_url, result_text)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (match_id) DO UPDATE SET provider = EXCLUDED.provider, external_match_id = EXCLUDED.external_match_id,
       scorecard_url = EXCLUDED.scorecard_url, result_text = EXCLUDED.result_text`,
    [matchId, s.provider ?? null, s.external_match_id ?? null, s.scorecard_url ?? null, s.result_text ?? null],
  );

export const statusSummary =async (tournamentId) => {
  const params = tournamentId ? [tournamentId] : [];
  const { rows } = await query(
    `SELECT match_status, COUNT(*)::int AS count FROM matches
      ${tournamentId ? 'WHERE tournament_id = $1' : ''} GROUP BY match_status`,
    params,
  );
  return Object.fromEntries(rows.map((r) => [r.match_status, r.count]));
};
