/**
 * Seed script.
 *   npm run db:seed            -> creates the first admin user (from SEED_ADMIN_* env vars)
 *   npm run db:seed -- --demo  -> also creates a demo tournament (BT2026) with 8 teams and 30 fixtures
 */
import bcrypt from 'bcryptjs';
import pool, { withTransaction } from '../config/db.js';
import env from '../config/env.js';
import { buildMatchCode } from '../utils/helpers.js';

const seedAdmin = async () => {
  const { email, name, password } = env.seedAdmin;
  const existing = await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [email]);
  if (existing.rowCount) {
    console.log(`[seed] admin ${email} already exists`);
    return;
  }
  if (!password || password.length < 8) {
    throw new Error('Set SEED_ADMIN_PASSWORD (at least 8 characters) in backend/.env before seeding');
  }
  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'admin')`,
    [name, email, hash],
  );
  console.log(`[seed] created admin user ${email}`);
};

const DEMO_TEAMS = [
  ['Bengaluru Blasters', 'BB'],
  ['Mysuru Mavericks', 'MM'],
  ['Hubballi Hawks', 'HH'],
  ['Mangaluru Mariners', 'MGM'],
  ['Belagavi Bulls', 'BLB'],
  ['Shivamogga Strikers', 'SS'],
  ['Davangere Dynamos', 'DD'],
  ['Kalaburagi Kings', 'KK'],
];

const seedDemo = async () => {
  const exists = await pool.query(`SELECT id FROM tournaments WHERE code_prefix = 'BT2026'`);
  if (exists.rowCount) {
    console.log('[seed] demo tournament BT2026 already exists');
    return;
  }

  await withTransaction(async (client) => {
    const venue = 'Hi Ideals Cricket Ground';
    const { rows: [t] } = await client.query(
      `INSERT INTO tournaments (name, slug, season, code_prefix, venue, start_date, end_date, status, description)
       VALUES ('Bengaluru Trophy 2026', 'bengaluru-trophy-2026', '2026', 'BT2026', $1,
               '2026-12-15', '2027-01-05', 'upcoming', 'Demo tournament with 30 fixtures')
       RETURNING id`,
      [venue],
    );

    const teamIds = [];
    for (const [name, short] of DEMO_TEAMS) {
      const { rows } = await client.query(
        'INSERT INTO teams (tournament_id, name, short_name) VALUES ($1, $2, $3) RETURNING id',
        [t.id, name, short],
      );
      teamIds.push(rows[0].id);
    }

    // 28 round-robin league matches + 2 semi-finals = 30 fixtures, 2 per day (09:30 and 14:00 IST).
    const pairs = [];
    for (let i = 0; i < teamIds.length; i += 1)
      for (let j = i + 1; j < teamIds.length; j += 1) pairs.push([teamIds[i], teamIds[j]]);
    const fixtures = pairs.map((p) => ({ teams: p, stage: 'league' }));
    fixtures.push({ teams: [teamIds[0], teamIds[3]], stage: 'semi_final' });
    fixtures.push({ teams: [teamIds[1], teamIds[2]], stage: 'semi_final' });

    const start = new Date('2026-12-15T04:00:00Z'); // 09:30 IST
    for (let n = 0; n < fixtures.length; n += 1) {
      const day = Math.floor(n / 2);
      const at = new Date(start.getTime() + day * 86400000 + (n % 2) * 4.5 * 3600000);
      const number = n + 1;
      await client.query(
        `INSERT INTO matches (tournament_id, match_number, match_code, stage, team_a_id, team_b_id, scheduled_at, venue)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [t.id, number, buildMatchCode('BT2026', number), fixtures[n].stage, fixtures[n].teams[0], fixtures[n].teams[1], at, venue],
      );
    }
    console.log(`[seed] created demo tournament BT2026 with ${teamIds.length} teams and ${fixtures.length} fixtures`);
  });
};

const run = async () => {
  await seedAdmin();
  if (process.argv.includes('--demo')) await seedDemo();
};

run()
  .catch((err) => {
    console.error('[seed] failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
