import { query } from '../../config/db.js';
import { buildUpdateSet } from '../../utils/helpers.js';

const SELECT_WITH_COUNTS = `
  SELECT t.*,
         (SELECT COUNT(*) FROM teams   tm WHERE tm.tournament_id = t.id)::int AS team_count,
         (SELECT COUNT(*) FROM matches m  WHERE m.tournament_id  = t.id)::int AS match_count
    FROM tournaments t`;

export const findAll = async ({ status, search, includeDrafts }) => {
  const where = [];
  const params = [];
  if (!includeDrafts) where.push(`t.status <> 'draft'`);
  if (status) {
    params.push(status);
    where.push(`t.status = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    where.push(`(t.name ILIKE $${params.length} OR t.code_prefix ILIKE $${params.length})`);
  }
  const sql = `${SELECT_WITH_COUNTS} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
               ORDER BY t.start_date DESC NULLS LAST, t.created_at DESC`;
  return (await query(sql, params)).rows;
};

export const findById = async (id) => (await query(`${SELECT_WITH_COUNTS} WHERE t.id = $1`, [id])).rows[0];

export const findBySlug = async (slug) =>
  (await query(`${SELECT_WITH_COUNTS} WHERE t.slug = $1`, [slug])).rows[0];

export const create = async (data) => {
  const keys = Object.keys(data);
  const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
  const sql = `INSERT INTO tournaments (${keys.join(', ')}) VALUES (${placeholders}) RETURNING id`;
  const { rows } = await query(sql, keys.map((k) => data[k]));
  return findById(rows[0].id);
};

export const update = async (id, fields) => {
  const { clause, values, nextIndex } = buildUpdateSet(fields);
  await query(`UPDATE tournaments SET ${clause} WHERE id = $${nextIndex}`, [...values, id]);
  return findById(id);
};

export const remove = (id) => query('DELETE FROM tournaments WHERE id = $1', [id]);

export const slugExists = async (slug, excludeId = 0) =>
  (await query('SELECT 1 FROM tournaments WHERE slug = $1 AND id <> $2', [slug, excludeId])).rowCount > 0;

export const countStartedMatches = async (id) =>
  (
    await query(
      `SELECT COUNT(*)::int AS n FROM matches WHERE tournament_id = $1 AND match_status <> 'UPCOMING'`,
      [id],
    )
  ).rows[0].n;
