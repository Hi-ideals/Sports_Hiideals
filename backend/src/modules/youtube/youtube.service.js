import env from '../../config/env.js';
import { query } from '../../config/db.js';
import ApiError from '../../utils/ApiError.js';
import { encrypt, decrypt, randomToken } from '../../utils/crypto.js';
import * as OAuthModel from './oauth.model.js';
import { SCOPES, createOAuthClient, ensureConfigured, youtubeGet } from './youtube.client.js';
import { mapBroadcast, mapVideo } from './youtube.utils.js';
import { recordCall } from '../monitoring/quota.service.js';
import { logAudit } from '../audit/audit.service.js';

// ================================================================ OAuth flow

/** Step 1: build the Google consent URL. The state is single-use and expires in 10 minutes. */
export const getConnectUrl = async (userId) => {
  ensureConfigured();
  const state = randomToken(24);
  await OAuthModel.createState(state, userId);
  OAuthModel.purgeOldStates().catch(() => {});
  return createOAuthClient().generateAuthUrl({
    access_type: 'offline', // we need a refresh token for background workers
    prompt: 'consent', // always return a refresh token, even on re-connect
    include_granted_scopes: true,
    scope: SCOPES,
    state,
  });
};

const frontendRedirect = (params) =>
  `${env.frontendUrl}/admin/youtube?${new URLSearchParams(params).toString()}`;

/**
 * Step 2: Google redirects back here. Always returns a URL on the admin site
 * (success or a readable error), never throws to the browser.
 */
export const handleCallback = async ({ code, state, error }, ip) => {
  if (!env.google.isConfigured) {
    return frontendRedirect({ error: 'YouTube integration is not configured on the server yet.' });
  }
  try {
    const stateRow = state ? await OAuthModel.consumeState(state) : null;
    if (!stateRow) return frontendRedirect({ error: 'The connection request expired or is invalid. Please try again.' });
    if (error) return frontendRedirect({ error: error === 'access_denied' ? 'Access was not granted on Google.' : error });
    if (!code) return frontendRedirect({ error: 'Google did not return an authorisation code.' });

    const client = createOAuthClient();
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    const granted = (tokens.scope || '').split(' ').filter(Boolean);
    if (!granted.includes(SCOPES[0])) {
      return frontendRedirect({ error: 'YouTube read permission was not granted. Tick the YouTube permission and try again.' });
    }

    // Which channel did the user authorise?
    const { data } = await client.request({
      url: 'https://www.googleapis.com/youtube/v3/channels',
      params: { part: 'id,snippet', mine: true },
    });
    recordCall('channels');
    const channel = data.items?.[0];
    if (!channel) return frontendRedirect({ error: 'This Google account has no YouTube channel.' });

    let email = null;
    if (tokens.id_token) {
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: env.google.clientId });
      email = ticket.getPayload()?.email ?? null;
    }

    // Google only sends a refresh token on first consent; keep the existing one otherwise.
    let refreshTokenEncrypted = tokens.refresh_token ? encrypt(tokens.refresh_token) : null;
    if (!refreshTokenEncrypted) {
      const existing = await OAuthModel.findByChannel(channel.id);
      if (!existing) {
        return frontendRedirect({
          error: 'Google did not return a refresh token. Remove this app under your Google account > Security > Third-party access, then connect again.',
        });
      }
      refreshTokenEncrypted = existing.refresh_token_encrypted;
    }

    const credential = await OAuthModel.upsertCredential({
      channelId: channel.id,
      channelTitle: channel.snippet?.title ?? channel.id,
      email,
      refreshTokenEncrypted,
      scopes: granted,
      expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      connectedBy: stateRow.user_id,
    });

    await logAudit({
      req: { user: { id: stateRow.user_id }, ip },
      action: 'youtube.connect',
      entityType: 'oauth_credential',
      entityId: credential.id,
      newValues: { channel_id: channel.id, channel_title: credential.youtube_channel_title, email },
    });
    return frontendRedirect({ connected: credential.youtube_channel_title });
  } catch (err) {
    console.error('[youtube] OAuth callback failed', err);
    return frontendRedirect({ error: 'Could not complete the YouTube connection. Check the API logs.' });
  }
};

// ================================================================ connections

export const getStatus = async () => ({
  configured: env.google.isConfigured,
  missing: env.google.missing,
  redirect_uri: env.google.redirectUri,
  scopes: SCOPES,
  connections: await OAuthModel.listCredentials(),
});

export const disconnect = async (req, id) => {
  const credential = await OAuthModel.findById(id);
  if (!credential) throw ApiError.notFound('Connection not found');

  // Best effort: revoke the token at Google too.
  if (env.google.isConfigured) {
    try {
      await createOAuthClient().revokeToken(decrypt(credential.refresh_token_encrypted));
    } catch (err) {
      console.warn('[youtube] token revoke failed (continuing):', err.message);
    }
  }
  await OAuthModel.remove(id);
  await logAudit({
    req,
    action: 'youtube.disconnect',
    entityType: 'oauth_credential',
    entityId: id,
    oldValues: { channel_id: credential.youtube_channel_id, channel_title: credential.youtube_channel_title },
  });
};

/**
 * The credential to use for a tournament: its configured channel if set,
 * otherwise the only active connection. Returns null when nothing usable is connected.
 */
export const getCredentialFor = async (tournament) => {
  if (tournament?.youtube_channel_id) {
    const c = await OAuthModel.findByChannel(tournament.youtube_channel_id);
    return c && c.status !== 'revoked' ? c : null;
  }
  const active = await OAuthModel.findActive();
  return active[0] ?? null;
};

const requireCredential = async (tournament) => {
  const credential = await getCredentialFor(tournament);
  if (!credential) {
    throw ApiError.badRequest(
      tournament?.youtube_channel_id
        ? `YouTube channel ${tournament.youtube_channel_id} is not connected`
        : 'No YouTube channel is connected',
    );
  }
  return credential;
};

// ================================================================ YouTube reads

/** Broadcasts on the connected channel (newest first), with the match each is already linked to. */
export const listChannelBroadcasts = async ({ tournamentId, pageToken }) => {
  ensureConfigured();
  const tournament = tournamentId
    ? (await query('SELECT * FROM tournaments WHERE id = $1', [tournamentId])).rows[0]
    : null;
  const credential = await requireCredential(tournament);

  const data = await youtubeGet(credential, 'liveBroadcasts', {
    part: 'id,snippet,status,contentDetails',
    mine: true,
    broadcastType: 'all',
    maxResults: 50,
    ...(pageToken && { pageToken }),
  });
  const items = (data.items || []).map(mapBroadcast);

  const ids = items.map((i) => i.youtube_broadcast_id);
  const { rows: linked } = ids.length
    ? await query(
        `SELECT mb.youtube_broadcast_id, m.id AS match_id, m.match_code
           FROM match_broadcasts mb JOIN matches m ON m.id = mb.match_id
          WHERE mb.youtube_broadcast_id = ANY($1)`,
        [ids],
      )
    : { rows: [] };
  const byId = Object.fromEntries(linked.map((l) => [l.youtube_broadcast_id, l]));

  return {
    channel: { id: credential.youtube_channel_id, title: credential.youtube_channel_title },
    items: items.map((i) => ({ ...i, linked_match: byId[i.youtube_broadcast_id] ?? null })),
    next_page_token: data.nextPageToken ?? null,
  };
};

/** Fetch one broadcast from the channel. Returns null when it is not on that channel. */
export const fetchBroadcast = async (credential, broadcastId) => {
  const data = await youtubeGet(credential, 'liveBroadcasts', {
    part: 'id,snippet,status,contentDetails',
    id: broadcastId,
  });
  return data.items?.[0] ? mapBroadcast(data.items[0]) : null;
};

/** Fetch video details (up to 50 IDs per call). Returns a map id -> mapped video. */
export const fetchVideos = async (credential, videoIds) => {
  const result = {};
  for (let i = 0; i < videoIds.length; i += 50) {
    const data = await youtubeGet(credential, 'videos', {
      part: 'id,snippet,contentDetails,status,processingDetails,liveStreamingDetails',
      id: videoIds.slice(i, i + 50).join(','),
      maxResults: 50,
    });
    for (const v of data.items || []) result[v.id] = mapVideo(v);
  }
  return result;
};
