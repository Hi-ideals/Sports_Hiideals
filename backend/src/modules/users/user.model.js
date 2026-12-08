import { query } from '../../config/db.js';
import { buildUpdateSet } from '../../utils/helpers.js';

const PUBLIC_COLUMNS = 'id, name, email, role, is_active, last_login_at, created_at, updated_at';

export const findAll = async () =>
  (await query(`SELECT ${PUBLIC_COLUMNS} FROM users ORDER BY created_at`)).rows;

export const findById = async (id) =>
  (await query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [id])).rows[0];

export const findByIdWithHash = async (id) =>
  (await query('SELECT * FROM users WHERE id = $1', [id])).rows[0];

export const findByEmailWithHash = async (email) =>
  (await query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email])).rows[0];

export const create = async ({ name, email, passwordHash, role }) =>
  (
    await query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)
       RETURNING ${PUBLIC_COLUMNS}`,
      [name, email, passwordHash, role],
    )
  ).rows[0];

export const update = async (id, fields) => {
  const { clause, values, nextIndex } = buildUpdateSet(fields);
  return (
    await query(`UPDATE users SET ${clause} WHERE id = $${nextIndex} RETURNING ${PUBLIC_COLUMNS}`, [
      ...values,
      id,
    ])
  ).rows[0];
};

export const updatePassword = (id, passwordHash) =>
  query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, id]);

export const touchLastLogin = (id) => query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [id]);

export const countActiveAdmins = async () =>
  (await query(`SELECT COUNT(*)::int AS n FROM users WHERE role = 'admin' AND is_active`)).rows[0].n;
