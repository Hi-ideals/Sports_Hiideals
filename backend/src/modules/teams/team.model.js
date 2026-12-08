import { query } from '../../config/db.js';
import { buildUpdateSet } from '../../utils/helpers.js';

const SELECT = `
  SELECT tm.*,
         (SELECT COUNT(*) FROM matches m WHERE m.team_a_id = tm.id OR m.team_b_id = tm.id)::int AS match_count
    FROM teams tm`;

export const findByTournament = async (tournamentId) =>
  (await query(`${SELECT} WHERE tm.tournament_id = $1 ORDER BY tm.name`, [tournamentId])).rows;

export const findById = async (id) => (await query(`${SELECT} WHERE tm.id = $1`, [id])).rows[0];

export const create = async (tournamentId, { name, short_name, logo_url }) => {
  const { rows } = await query(
    `INSERT INTO teams (tournament_id, name, short_name, logo_url) VALUES ($1, $2, $3, $4) RETURNING id`,
    [tournamentId, name, short_name, logo_url ?? null],
  );
  return findById(rows[0].id);
};

export const update = async (id, fields) => {
  const { clause, values, nextIndex } = buildUpdateSet(fields);
  await query(`UPDATE teams SET ${clause} WHERE id = $${nextIndex}`, [...values, id]);
  return findById(id);
};

export const remove = (id) => query('DELETE FROM teams WHERE id = $1', [id]);
