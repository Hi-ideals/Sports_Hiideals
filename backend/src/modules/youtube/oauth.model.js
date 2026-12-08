import { query } from '../../config/db.js';

// ------------------------------------------------------------ OAuth states

export const createState = (state, userId, ttlMinutes = 10) =>
  query(
    `INSERT INTO oauth_states (state, user_id, expires_at) VALUES ($1, $2, NOW() + ($3 || ' minutes')::interval)`,
    [state, userId, String(ttlMinutes)],
  );

/** Atomically mark a state as used. Returns the row only if it was valid, unused and unexpired. */
export const consumeState = async (state) =>
  (
    await query(
      `UPDATE oauth_states SET used_at = NOW()
        WHERE state = $1 AND used_at IS NULL AND expires_at > NOW()
        RETURNING user_id`,
      [state],
    )
  ).rows[0];

export const purgeOldStates = () => query(`DELETE FROM oauth_states WHERE expires_at < NOW() - INTERVAL '1 day'`);

// ------------------------------------------------------------ credentials

// Never select refresh_token_encrypted unless it is actually needed.
const SAFE_COLUMNS = `id, provider, youtube_channel_id, youtube_channel_title, account_email, scopes,
  access_token_expires_at, status, last_error, connected_by, created_at, updated_at,
  uploads_playlist_id, push_subscribed_at, push_expires_at, push_last_error`;

export const listCredentials = async () =>
  (
    await query(
      `SELECT c.${SAFE_COLUMNS.split(', ').join(', c.')}, u.name AS connected_by_name
         FROM oauth_credentials c LEFT JOIN users u ON u.id = c.connected_by
        ORDER BY c.created_at`,
    )
  ).rows;

export const findById = async (id) => (await query('SELECT * FROM oauth_credentials WHERE id = $1', [id])).rows[0];

export const findByChannel = async (channelId) =>
  (await query('SELECT * FROM oauth_credentials WHERE youtube_channel_id = $1', [channelId])).rows[0];

export const findActive = async () =>
  (await query(`SELECT * FROM oauth_credentials WHERE status = 'active' ORDER BY created_at`)).rows;

/** Insert or refresh a channel connection (idempotent on youtube_channel_id). */
export const upsertCredential = async (c) =>
  (
    await query(
      `INSERT INTO oauth_credentials
         (youtube_channel_id, youtube_channel_title, account_email, refresh_token_encrypted, scopes,
          access_token_expires_at, status, last_error, connected_by)
       VALUES ($1, $2, $3, $4, $5, $6, 'active', NULL, $7)
       ON CONFLICT (youtube_channel_id) DO UPDATE SET
         youtube_channel_title   = EXCLUDED.youtube_channel_title,
         account_email           = EXCLUDED.account_email,
         refresh_token_encrypted = EXCLUDED.refresh_token_encrypted,
         scopes                  = EXCLUDED.scopes,
         access_token_expires_at = EXCLUDED.access_token_expires_at,
         status                  = 'active',
         last_error              = NULL,
         connected_by            = EXCLUDED.connected_by
       RETURNING ${SAFE_COLUMNS}`,
      [
        c.channelId,
        c.channelTitle,
        c.email,
        c.refreshTokenEncrypted,
        c.scopes,
        c.expiresAt,
        c.connectedBy,
      ],
    )
  ).rows[0];

export const setStatus = (id, status, lastError = null) =>
  query('UPDATE oauth_credentials SET status = $2, last_error = $3 WHERE id = $1', [id, status, lastError]);

export const setAccessExpiry = (id, expiresAt) =>
  query('UPDATE oauth_credentials SET access_token_expires_at = $2 WHERE id = $1', [id, expiresAt]);

export const remove = (id) => query('DELETE FROM oauth_credentials WHERE id = $1', [id]);
