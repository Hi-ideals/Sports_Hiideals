import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const required = (name, fallback) => {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'cricket_live',
    ssl: process.env.DB_SSL === 'true',
  },

  jwt: {
    secret: required('JWT_SECRET'),
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  },

  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, ''),

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/api/youtube/callback',
  },

  youtube: {
    // Daily YouTube Data API budget (Google's default project quota is 10,000 units).
    dailyQuota: Math.max(100, Number(process.env.YOUTUBE_DAILY_QUOTA || 10000)),
  },

  monitoring: {
    healthCheckSeconds: Math.max(30, Number(process.env.HEALTH_CHECK_INTERVAL_SECONDS || 60)),
    // Alert when a finished match still has no replay after this many hours.
    replayStuckHours: Math.max(1, Number(process.env.REPLAY_STUCK_HOURS || 6)),
  },

  alerts: {
    // Optional incoming-webhook URL (Slack / Google Chat / Teams) for new warning and critical alerts.
    webhookUrl: process.env.ALERT_WEBHOOK_URL || '',
  },

  security: {
    loginMaxAttempts: Math.max(3, Number(process.env.LOGIN_MAX_ATTEMPTS || 5)),
    loginWindowMinutes: Math.max(1, Number(process.env.LOGIN_WINDOW_MINUTES || 15)),
    // In production behind a reverse proxy: redirect http -> https and send HSTS.
    forceHttps: process.env.FORCE_HTTPS === 'true',
  },

  // 32-byte key as 64 hex characters, used to encrypt OAuth refresh tokens at rest.
  tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY || '',

  jobs: {
    // Set JOBS_ENABLED=false on extra API instances if you prefer a single worker process.
    enabled: process.env.JOBS_ENABLED !== 'false',
    livePollSeconds: Math.max(15, Number(process.env.LIVE_POLL_INTERVAL_SECONDS || 60)),
    // Start watching an upcoming match's broadcast this many hours before its scheduled time.
    liveLookaheadHours: Math.max(1, Number(process.env.LIVE_LOOKAHEAD_HOURS || 3)),
    // Phase 4: replay discovery (playlist scan) and archive readiness checks.
    replaySyncSeconds: Math.max(60, Number(process.env.REPLAY_SYNC_INTERVAL_SECONDS || 300)),
    replayCheckSeconds: Math.max(30, Number(process.env.REPLAY_CHECK_INTERVAL_SECONDS || 90)),
    replaySyncMaxPages: Math.max(1, Number(process.env.REPLAY_SYNC_MAX_PAGES || 4)),
    // A replay still processing after this many checks is marked failed (~2 days with the 60-min cap).
    replayMaxAttempts: Math.max(3, Number(process.env.REPLAY_MAX_ATTEMPTS || 60)),
  },

  // Optional YouTube push notifications (WebSub). Needs a public HTTPS URL for this API.
  push: {
    publicApiUrl: (process.env.PUBLIC_API_URL || '').replace(/\/+$/, ''),
    secret: process.env.WEBSUB_SECRET || '',
    hubUrl: process.env.WEBSUB_HUB_URL || 'https://pubsubhubbub.appspot.com/subscribe',
  },

  seedAdmin: {
    name: process.env.SEED_ADMIN_NAME || 'Super Admin',
    email: process.env.SEED_ADMIN_EMAIL || 'admin@hiideals.local',
    password: process.env.SEED_ADMIN_PASSWORD || '',
  },
};

env.isProduction = env.nodeEnv === 'production';

/**
 * Refuse to start in production with unsafe settings (SRS 10: secrets never weak or in source control).
 */
if (env.isProduction) {
  const problems = [];
  if (env.jwt.secret.length < 32 || /change_me|secret/i.test(env.jwt.secret)) problems.push('JWT_SECRET must be a random value of at least 32 characters');
  if (env.corsOrigin.includes('*')) problems.push('CORS_ORIGIN must list the real site origin(s), not *');
  if (env.google.isConfigured && !env.google.redirectUri.startsWith('https://')) problems.push('GOOGLE_REDIRECT_URI must use https in production');
  if (problems.length) throw new Error(`Unsafe production configuration:\n - ${problems.join('\n - ')}`);
}

/** Push needs an HTTPS callback the hub can reach, plus a secret to sign notifications. */
env.push.enabled = /^https:\/\//i.test(env.push.publicApiUrl) && env.push.secret.length >= 16;
env.push.callbackUrl = env.push.publicApiUrl ? `${env.push.publicApiUrl}/api/youtube/notifications` : null;

const isPlaceholder = (v) => !v || /^(your-|change_me|placeholder)/i.test(v);

/** True once real Google OAuth credentials and an encryption key are configured. */
env.google.isConfigured =
  !isPlaceholder(env.google.clientId) &&
  !isPlaceholder(env.google.clientSecret) &&
  /^[0-9a-f]{64}$/i.test(env.tokenEncryptionKey);

/** Human-readable list of what is still missing (shown on the admin YouTube page). */
env.google.missing = [
  isPlaceholder(env.google.clientId) && 'GOOGLE_CLIENT_ID',
  isPlaceholder(env.google.clientSecret) && 'GOOGLE_CLIENT_SECRET',
  !/^[0-9a-f]{64}$/i.test(env.tokenEncryptionKey) && 'TOKEN_ENCRYPTION_KEY (64 hex characters)',
].filter(Boolean);

export default env;
