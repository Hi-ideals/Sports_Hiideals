/**
 * Optional YouTube push notifications (WebSub / PubSubHubbub), FR-10.
 *
 * When PUBLIC_API_URL (https) and WEBSUB_SECRET are set, each connected channel
 * subscribes to https://www.youtube.com/xml/feeds/videos.xml?channel_id=<id>.
 * YouTube then POSTs an Atom entry whenever a video is published or its title /
 * description changes, so a replay is found within seconds instead of at the
 * next playlist scan. Polling stays on as the safety net: a lost or forged
 * notification never publishes anything by itself, it only triggers a normal check.
 */
import crypto from 'node:crypto';
import env from '../../config/env.js';
import { query } from '../../config/db.js';
import ApiError from '../../utils/ApiError.js';
import * as OAuthModel from './oauth.model.js';
import { handleVideoChange } from '../videos/replay.service.js';

const FEED = 'https://www.youtube.com/xml/feeds/videos.xml?channel_id=';
const LEASE_SECONDS = 5 * 86400; // the hub's maximum is about 10 days; renew well before

export const topicFor = (channelId) => `${FEED}${channelId}`;
const channelFromTopic = (topic) => {
  try {
    return new URL(topic).searchParams.get('channel_id');
  } catch {
    return null;
  }
};

// ------------------------------------------------------------ parsing / signature (pure)

/** Pull video/channel IDs out of the Atom XML YouTube sends. */
export const parseNotification = (xml = '') => {
  const deleted = xml.match(/<at:deleted-entry[^>]*ref="yt:video:([A-Za-z0-9_-]{11})"/);
  if (deleted) {
    const channel = xml.match(/<uri>[^<]*\/channel\/([A-Za-z0-9_-]+)<\/uri>/);
    return { kind: 'deleted', videoId: deleted[1], channelId: channel?.[1] ?? null };
  }
  const videoId = xml.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/)?.[1] ?? null;
  const channelId = xml.match(/<yt:channelId>([A-Za-z0-9_-]+)<\/yt:channelId>/)?.[1] ?? null;
  return { kind: 'update', videoId, channelId };
};

/** X-Hub-Signature: sha1=<hex HMAC of the raw body with our secret>. */
export const verifySignature = (rawBody, header, secret = env.push.secret) => {
  if (!secret || !header) return false;
  const [algo, sig] = String(header).split('=');
  if (!['sha1', 'sha256'].includes(algo) || !sig) return false;
  const expected = crypto.createHmac(algo, secret).update(rawBody, 'utf8').digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// ------------------------------------------------------------ hub verification (GET)

/**
 * The hub confirms a (un)subscribe request. Only answer for channels we have
 * connected, so nobody can use this endpoint to subscribe us to other feeds.
 * Returns the challenge to echo, or null to refuse.
 */
export const verifyIntent = async ({ mode, topic, challenge, lease }) => {
  const channelId = channelFromTopic(topic);
  if (!challenge || !channelId || !['subscribe', 'unsubscribe'].includes(mode)) return null;
  const credential = await OAuthModel.findByChannel(channelId);
  if (mode === 'subscribe') {
    if (!credential || credential.status === 'revoked') return null;
    const seconds = Number(lease) || LEASE_SECONDS;
    await query(
      `UPDATE oauth_credentials SET push_subscribed_at = NOW(), push_expires_at = NOW() + ($2 || ' seconds')::interval,
              push_last_error = NULL WHERE id = $1`,
      [credential.id, String(seconds)],
    );
  } else if (credential) {
    await query('UPDATE oauth_credentials SET push_subscribed_at = NULL, push_expires_at = NULL WHERE id = $1', [credential.id]);
  }
  return challenge;
};

// ------------------------------------------------------------ notifications (POST)

let rejectedCount = 0;
export const pushRejectedCount = () => rejectedCount;

/** Store the notification, then process it in the background. Never throws to the hub. */
export const receiveNotification = async (rawBody, signatureHeader) => {
  const body = typeof rawBody === 'string' ? rawBody : '';
  // The endpoint is public: anything not signed with our secret is dropped without
  // touching the database, so it cannot be used to fill the table.
  if (!env.push.secret || !verifySignature(body, signatureHeader)) {
    rejectedCount += 1;
    if (rejectedCount <= 5 || rejectedCount % 100 === 0) {
      console.warn(`[push] dropped notification with missing/invalid signature (total ${rejectedCount})`);
    }
    return;
  }
  const { kind, videoId, channelId } = parseNotification(body);

  const { rows } = await query(
    `INSERT INTO youtube_notifications (youtube_video_id, youtube_channel_id, kind, signature_valid, raw_body)
     VALUES ($1, $2, $3, TRUE, $4) RETURNING id`,
    [videoId, channelId, kind, body.slice(0, 20000)],
  );
  const id = rows[0].id;

  if (!videoId) {
    await finish(id, 'ignored: no video id in notification');
    return;
  }
  setImmediate(() => processNotification(id, channelId, videoId));
};

const finish = (id, result) =>
  query('UPDATE youtube_notifications SET processed_at = NOW(), result = $2 WHERE id = $1', [id, String(result).slice(0, 1000)]);

const processNotification = async (id, channelId, videoId) => {
  try {
    const credential = channelId ? await OAuthModel.findByChannel(channelId) : null;
    if (!credential || credential.status !== 'active') {
      await finish(id, 'ignored: channel not connected');
      return;
    }
    await finish(id, await handleVideoChange(credential, videoId));
  } catch (err) {
    console.error('[push] notification failed', err.message);
    await finish(id, `error: ${err.message}`).catch(() => {});
  }
};

export const recentNotifications = async (limit = 10) =>
  (
    await query(
      `SELECT id, youtube_video_id, youtube_channel_id, kind, signature_valid, result, received_at, processed_at
         FROM youtube_notifications ORDER BY received_at DESC LIMIT $1`,
      [limit],
    )
  ).rows;

// ------------------------------------------------------------ subscribing

const ensurePushEnabled = () => {
  if (!env.push.enabled) {
    throw ApiError.badRequest('Push notifications are off. Set PUBLIC_API_URL (https) and WEBSUB_SECRET (16+ characters) in backend/.env.');
  }
};

/** Ask the hub to (re)subscribe. The hub confirms asynchronously via verifyIntent(). */
export const subscribe = async (credential, mode = 'subscribe') => {
  ensurePushEnabled();
  const form = new URLSearchParams({
    'hub.callback': env.push.callbackUrl,
    'hub.topic': topicFor(credential.youtube_channel_id),
    'hub.mode': mode,
    'hub.verify': 'async',
    'hub.lease_seconds': String(LEASE_SECONDS),
    'hub.secret': env.push.secret,
  });
  try {
    const res = await fetch(env.push.hubUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    if (res.status !== 202 && res.status !== 204) {
      throw new Error(`hub answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
    await query('UPDATE oauth_credentials SET push_last_error = NULL WHERE id = $1', [credential.id]);
    return { requested: true };
  } catch (err) {
    await query('UPDATE oauth_credentials SET push_last_error = $2 WHERE id = $1', [credential.id, err.message]);
    throw ApiError.badRequest(`Push subscription failed: ${err.message}`);
  }
};

/** Job: renew subscriptions that are missing or expire within a day. */
export const runPushRenew = async () => {
  if (!env.push.enabled || !env.google.isConfigured) return { skipped: 'Push notifications are off' };
  const { rows } = await query(
    `SELECT * FROM oauth_credentials
      WHERE status = 'active' AND (push_expires_at IS NULL OR push_expires_at < NOW() + INTERVAL '1 day')`,
  );
  const renewed = [];
  const errors = [];
  for (const c of rows) {
    try {
      await subscribe(c);
      renewed.push(c.youtube_channel_title);
    } catch (err) {
      errors.push(`${c.youtube_channel_title}: ${err.message}`);
    }
  }
  return { renewed, errors };
};

export const subscribeAll = async () => {
  ensurePushEnabled();
  const active = await OAuthModel.findActive();
  if (!active.length) throw ApiError.badRequest('No YouTube channel is connected');
  for (const c of active) await subscribe(c);
  return { requested: active.map((c) => c.youtube_channel_title) };
};

export const pushStatus = async () => ({
  enabled: env.push.enabled,
  callback_url: env.push.callbackUrl,
  hint: env.push.enabled
    ? null
    : 'Set PUBLIC_API_URL (the public https address of this API) and WEBSUB_SECRET (16+ random characters) to receive instant upload notifications. Until then, new uploads are found by the playlist scan.',
  rejected_since_start: rejectedCount,
  recent: await recentNotifications(10),
});
