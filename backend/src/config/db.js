import pg from 'pg';
import env from './env.js';

// Return BIGINT/NUMERIC counts as JS numbers (safe for our ID ranges).
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
// Keep DATE columns as plain 'YYYY-MM-DD' strings (avoids timezone shifts).
pg.types.setTypeParser(1082, (v) => v);

const pool = new pg.Pool({
  ...env.db,
  ssl: env.db.ssl ? { rejectUnauthorized: false } : false,
  max: 10,
});

pool.on('error', (err) => {
  console.error('[db] Unexpected idle client error', err);
});

export const query = (text, params) => pool.query(text, params);

/**
 * Run a set of queries inside a single transaction.
 * Usage: await withTransaction(async (client) => { await client.query(...) })
 */
export const withTransaction = async (fn) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export default pool;
