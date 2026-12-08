/**
 * Test helpers: an in-memory fake of Google OAuth + YouTube Data API, app start-up,
 * database reset and a tiny API client.
 *
 * Only google-auth-library is replaced. Everything above it (youtube.client.js with
 * quota accounting, revoked-token and quota error handling, all services, jobs,
 * routes and SQL) is the real code.
 */
import { mock } from 'node:test';
import crypto from 'node:crypto';

export const CHANNEL_ID = 'UCtestHiIdealsChannel01';
export const CHANNEL_TITLE = 'Hi Ideals Cricket (test)';
export const UPLOADS_PLAYLIST = 'UUtestHiIdealsChannel01';

// ================================================================ fake YouTube

export const yt = {
  broadcasts: new Map(), // id -> raw liveBroadcast resource
  videos: new Map(), // id -> raw video resource
  uploads: [], // newest first: { id, at }
  calls: {}, // resource -> count of requests that reached "YouTube"
  revoked: false,
  quotaExceeded: false,
  reset() {
    this.broadcasts.clear();
    this.videos.clear();
    this.uploads = [];
    this.calls = {};
    this.revoked = false;
    this.quotaExceeded = false;
  },
  totalCalls() {
    return Object.values(this.calls).reduce((a, b) => a + b, 0);
  },
};

export const broadcast = (id, { title, lifecycle = 'ready', privacy = 'public', start = null, end = null }) => ({
  id,
  snippet: { title, scheduledStartTime: new Date().toISOString(), actualStartTime: start, actualEndTime: end, thumbnails: {} },
  status: { lifeCycleStatus: lifecycle, privacyStatus: privacy },
  contentDetails: { boundStreamId: `stream-${id}` },
});

export const setLifecycle = (id, lifecycle) => {
  const b = yt.broadcasts.get(id);
  b.status.lifeCycleStatus = lifecycle;
  if (lifecycle === 'live') b.snippet.actualStartTime = new Date().toISOString();
  if (lifecycle === 'complete') b.snippet.actualEndTime = new Date().toISOString();
};

/** Raw YouTube video resource. Defaults = a finished, public, embeddable upload. */
export const video = (id, {
  title,
  privacy = 'public',
  embeddable = true,
  upload = 'processed',
  processing = 'succeeded',
  live = 'none',
  duration = 'PT3H12M5S',
  wasLive = false,
  at = new Date().toISOString(),
} = {}) => ({
  id,
  snippet: { title, description: `${title} - description`, channelId: CHANNEL_ID, liveBroadcastContent: live, publishedAt: at, thumbnails: { high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } } },
  contentDetails: { duration },
  status: { privacyStatus: privacy, embeddable, uploadStatus: upload },
  processingDetails: { processingStatus: processing },
  ...(wasLive && { liveStreamingDetails: { actualStartTime: at, actualEndTime: at } }),
});

/** A live archive that YouTube is still processing. */
export const processingArchive = (id, title) =>
  video(id, { title, upload: 'uploaded', processing: 'processing', duration: 'P0D', wasLive: true });

const apiError = (status, reason, message = reason) => {
  const err = new Error(message);
  err.response = { status, data: { error: { code: status, message, errors: [{ reason }] } } };
  return err;
};

const handle = ({ url, params = {} }) => {
  const resource = new URL(url).pathname.split('/').pop();
  yt.calls[resource] = (yt.calls[resource] || 0) + 1;

  if (yt.revoked) {
    const err = new Error('invalid_grant');
    err.response = { status: 400, data: { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' } };
    throw err;
  }
  if (yt.quotaExceeded) throw apiError(403, 'quotaExceeded', 'The request cannot be completed because you have exceeded your quota.');

  const ids = params.id ? String(params.id).split(',') : null;
  switch (resource) {
    case 'channels':
      return { items: [{ id: CHANNEL_ID, snippet: { title: CHANNEL_TITLE }, contentDetails: { relatedPlaylists: { uploads: UPLOADS_PLAYLIST } } }] };
    case 'liveBroadcasts':
      return { items: ids ? ids.map((i) => yt.broadcasts.get(i)).filter(Boolean) : [...yt.broadcasts.values()] };
    case 'videos':
      return { items: ids.map((i) => yt.videos.get(i)).filter(Boolean) };
    case 'playlistItems':
      return { items: yt.uploads.map((u) => ({ contentDetails: { videoId: u.id, videoPublishedAt: u.at } })) };
    default:
      throw apiError(404, 'notFound', `fake YouTube has no ${resource}`);
  }
};

export const GOOD_CODE = 'good-auth-code';

class FakeOAuth2Client {
  constructor(opts = {}) {
    this.opts = opts;
  }

  setCredentials(c) {
    this.credentials = c;
  }

  on() {}

  generateAuthUrl(o) {
    const q = new URLSearchParams({
      client_id: this.opts.clientId,
      redirect_uri: this.opts.redirectUri,
      scope: o.scope.join(' '),
      state: o.state,
      access_type: o.access_type,
      prompt: o.prompt,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  }

  async getToken(code) {
    if (code !== GOOD_CODE) throw new Error('invalid_grant: bad code');
    return {
      tokens: {
        access_token: 'access-token',
        refresh_token: 'super-secret-refresh-token',
        scope: 'https://www.googleapis.com/auth/youtube.readonly openid email',
        expiry_date: Date.now() + 3600000,
      },
    };
  }

  async request(opts) {
    return { data: handle(opts) };
  }

  async verifyIdToken() {
    return { getPayload: () => ({ email: 'owner@example.com' }) };
  }

  async revokeToken() {}
}

/** Must be called before the app (or anything that imports google-auth-library) is imported. */
export const installYoutubeFake = () => {
  mock.module('google-auth-library', { namedExports: { OAuth2Client: FakeOAuth2Client } });
};

// ================================================================ app + database

export const startApp = async () => {
  const [{ default: app }, db] = await Promise.all([import('../src/app.js'), import('../src/config/db.js')]);
  await import('../src/jobs/index.js'); // registers jobs (not started: JOBS_ENABLED=false)
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  return {
    base,
    db,
    close: async () => {
      await new Promise((r) => server.close(r));
      await db.default.end();
    },
  };
};

/** Empty every table of the TEST database. */
export const resetDatabase = async ({ query }) => {
  const { rows } = await query('SELECT current_database() AS name');
  if (!rows[0].name.endsWith('_test')) throw new Error(`Refusing to wipe database "${rows[0].name}"`);
  const tables = (
    await query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'`)
  ).rows.map((r) => `"${r.tablename}"`);
  await query(`TRUNCATE ${tables.join(', ')} RESTART IDENTITY CASCADE`);
};

export const createUser = async ({ query }, { name, email, password, role }) => {
  const { default: bcrypt } = await import('bcryptjs');
  const hash = await bcrypt.hash(password, 4);
  return (await query(`INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4) RETURNING id`, [name, email, hash, role])).rows[0].id;
};

// ================================================================ API client

export const client = (base) => {
  const call = async (method, path, { body, token, headers = {}, raw = false, redirect = 'follow' } = {}) => {
    const res = await fetch(`${base}${path}`, {
      method,
      redirect,
      headers: {
        ...(body !== undefined && typeof body !== 'string' && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    if (raw) return res;
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { text };
    }
    return { status: res.status, body: json, headers: res.headers };
  };
  return {
    get: (p, o) => call('GET', p, o),
    post: (p, body, o = {}) => call('POST', p, { ...o, body }),
    put: (p, body, o = {}) => call('PUT', p, { ...o, body }),
    del: (p, o) => call('DELETE', p, o),
    raw: call,
    login: async (email, password) => {
      const r = await call('POST', '/auth/login', { body: { email, password } });
      if (r.status !== 200) throw new Error(`login failed for ${email}: ${r.status} ${JSON.stringify(r.body)}`);
      return r.body.data.token;
    },
  };
};

/** Signed WebSub notification body + header for a video. */
export const signedNotification = (secret, videoId, channelId = CHANNEL_ID) => {
  const xml = `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"><entry><yt:videoId>${videoId}</yt:videoId><yt:channelId>${channelId}</yt:channelId></entry></feed>`;
  const sig = `sha1=${crypto.createHmac('sha1', secret).update(xml).digest('hex')}`;
  return { xml, sig };
};

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Wait until fn() is truthy (fire-and-forget writes, background notification processing). */
export const eventually = async (fn, { timeout = 5000, interval = 50 } = {}) => {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await sleep(interval);
  }
  return last;
};
