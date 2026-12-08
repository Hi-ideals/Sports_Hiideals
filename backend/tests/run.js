/**
 * npm test
 *
 * Runs the unit and acceptance tests against a SEPARATE database
 * (TEST_DB_NAME, default cricket_live_test). The real database is never touched.
 * Google / YouTube are replaced by an in-memory fake, so no credentials,
 * network or quota are needed.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dbName = process.env.TEST_DB_NAME || 'cricket_live_test';
if (!dbName.endsWith('_test')) {
  console.error(`Refusing to run: TEST_DB_NAME must end with "_test" (got "${dbName}").`);
  process.exit(1);
}

// Values set here win over backend/.env (dotenv never overrides existing variables).
const env = {
  ...process.env,
  NODE_ENV: 'test',
  DB_NAME: dbName,
  JOBS_ENABLED: 'false', // tests run jobs explicitly
  GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'test-client-secret',
  GOOGLE_REDIRECT_URI: 'http://localhost:5000/api/youtube/callback',
  TOKEN_ENCRYPTION_KEY: '0123456789abcdef'.repeat(4),
  FRONTEND_URL: 'http://localhost:5173',
  PUBLIC_API_URL: 'https://api.test.example',
  WEBSUB_SECRET: 'websub-test-secret-0123456789',
  ALERT_WEBHOOK_URL: '',
  YOUTUBE_DAILY_QUOTA: '10000',
  REPLAY_MAX_ATTEMPTS: '60',
  LOGIN_MAX_ATTEMPTS: '5',
};

const run = (args, label) => {
  const r = spawnSync(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`\n${label} failed (exit ${r.status}).`);
    process.exit(r.status || 1);
  }
};

console.log(`[test] using database "${dbName}"`);
run(['src/db/createDatabase.js'], 'Creating the test database');
run(['src/db/migrate.js'], 'Migrating the test database');

const files = process.argv.slice(2).length ? process.argv.slice(2) : ['tests/**/*.test.js'];
run(['--experimental-test-module-mocks', '--test', '--test-concurrency=1', ...files], 'Tests');
