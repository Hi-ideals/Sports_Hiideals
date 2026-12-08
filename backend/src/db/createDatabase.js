/** Create the application database (DB_NAME) if it does not exist yet. */
import pg from 'pg';
import env from '../config/env.js';

const run = async () => {
  const client = new pg.Client({ ...env.db, database: 'postgres' });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      env.db.database,
    ]);
    if (rowCount) {
      console.log(`[db] database "${env.db.database}" already exists`);
      return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(env.db.database)) throw new Error('DB_NAME may only contain letters, digits and _');
    await client.query(`CREATE DATABASE ${env.db.database}`);
    console.log(`[db] created database "${env.db.database}"`);
  } finally {
    await client.end();
  }
};

run().catch((err) => {
  console.error('[db] could not create database:', err.message);
  process.exitCode = 1;
});
