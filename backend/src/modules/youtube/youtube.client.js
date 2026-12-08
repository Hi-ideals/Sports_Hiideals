/**
 * Thin YouTube Data API v3 client on top of google-auth-library.
 * Handles access-token refresh, revoked tokens and quota errors.
 */
import { OAuth2Client } from 'google-auth-library';
import env from '../../config/env.js';
import ApiError from '../../utils/ApiError.js';
import { decrypt } from '../../utils/crypto.js';
import * as OAuthModel from './oauth.model.js';
import { assertQuotaAvailable, recordCall, markExhausted } from '../monitoring/quota.service.js';

const API_BASE = 'https://www.googleapis.com/youtube/v3';

// youtube.readonly is enough to read broadcasts, playlists and videos.
// (API-created broadcasts, a later option in FR-05, will need the full "youtube" scope.)
export const SCOPES = ['https://www.googleapis.com/auth/youtube.readonly', 'openid', 'email'];

export const ensureConfigured = () => {
  if (!env.google.isConfigured) {
    throw new ApiError(
      503,
      `YouTube integration is not configured yet. Set ${env.google.missing.join(', ')} in backend/.env and restart the API.`,
    );
  }
};

export const createOAuthClient = () =>
  new OAuth2Client({
    clientId: env.google.clientId,
    clientSecret: env.google.clientSecret,
    redirectUri: env.google.redirectUri,
  });

/** OAuth client authorised with a stored (encrypted) refresh token. */
const clientForCredential = (credential) => {
  const client = createOAuthClient();
  client.setCredentials({ refresh_token: decrypt(credential.refresh_token_encrypted) });
  client.on('tokens', (tokens) => {
    if (tokens.expiry_date) {
      OAuthModel.setAccessExpiry(credential.id, new Date(tokens.expiry_date)).catch(() => {});
    }
  });
  return client;
};

const isRevoked = (err) =>
  err?.response?.data?.error === 'invalid_grant' || /invalid_grant|Token has been expired or revoked/i.test(err?.message);

/**
 * GET a YouTube Data API resource as the given channel credential.
 * Throws ApiError with a clear, admin-facing message on failure.
 */
export const youtubeGet = async (credential, resource, params) => {
  ensureConfigured();
  try {
    await assertQuotaAvailable(resource);
  } catch (err) {
    throw new ApiError(429, err.message);
  }
  try {
    const res = await clientForCredential(credential).request({ url: `${API_BASE}/${resource}`, params });
    recordCall(resource);
    if (credential.status === 'error') await OAuthModel.setStatus(credential.id, 'active');
    return res.data;
  } catch (err) {
    recordCall(resource, { ok: false });
    if (isRevoked(err)) {
      await OAuthModel.setStatus(credential.id, 'revoked', 'Access was revoked or expired. Reconnect the channel.');
      throw new ApiError(409, `YouTube access for "${credential.youtube_channel_title}" was revoked or expired. Reconnect the channel.`);
    }
    const apiError = err?.response?.data?.error;
    const reason = apiError?.errors?.[0]?.reason;
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
      markExhausted();
      throw new ApiError(429, 'YouTube API daily quota exceeded. Try again after the quota resets.');
    }
    const message = apiError?.message || err.message || 'YouTube API request failed';
    // Permission problems are a property of the connection; show them on the YouTube page.
    if ([401, 403].includes(err?.response?.status)) {
      await OAuthModel.setStatus(credential.id, 'error', message).catch(() => {});
    }
    throw new ApiError(502, `YouTube API error: ${message}`);
  }
};
