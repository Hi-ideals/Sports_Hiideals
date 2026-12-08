/**
 * npm run db:backup
 *
 * Writes a compressed pg_dump of DB_NAME to BACKUP_DIR (default backend/backups)
 * and keeps the newest BACKUP_KEEP files (default 14). Schedule it daily with
 * cron / Windows Task Scheduler. Restore with:
 *   pg_restore --clean --if-exists -d <db> backups/<file>.dump
 * Needs pg_dump on PATH (or PG_BIN pointing at PostgreSQL's bin folder).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import env from '../config/env.js';

const dir = path.resolve(process.env.BACKUP_DIR || 'backups');
const keep = Math.max(1, Number(process.env.BACKUP_KEEP || 14));
const pgDump = process.env.PG_BIN ? path.join(process.env.PG_BIN, 'pg_dump') : 'pg_dump';

fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const file = path.join(dir, `${env.db.database}-${stamp}.dump`);

const result = spawnSync(
  pgDump,
  ['--format=custom', '--compress=9', '--no-owner', '-h', env.db.host, '-p', String(env.db.port), '-U', env.db.user, '-f', file, env.db.database],
  { env: { ...process.env, PGPASSWORD: env.db.password }, stdio: ['ignore', 'inherit', 'inherit'] },
);

if (result.error || result.status !== 0) {
  console.error(`[backup] FAILED: ${result.error?.message ?? `pg_dump exited with ${result.status}`}`);
  fs.rmSync(file, { force: true });
  process.exit(1);
}

const size = (fs.statSync(file).size / 1024).toFixed(1);
console.log(`[backup] wrote ${file} (${size} KB)`);

// Rotate: keep the newest `keep` dumps of this database.
const old = fs
  .readdirSync(dir)
  .filter((f) => f.startsWith(`${env.db.database}-`) && f.endsWith('.dump'))
  .sort()
  .reverse()
  .slice(keep);
for (const f of old) {
  fs.rmSync(path.join(dir, f));
  console.log(`[backup] removed old backup ${f}`);
}
