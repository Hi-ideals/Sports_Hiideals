import env from '../../config/env.js';
import { withTransaction } from '../../config/db.js';
import ApiError from '../../utils/ApiError.js';
import * as BroadcastModel from './broadcast.model.js';
import * as MatchModel from '../matches/match.model.js';
import * as TournamentModel from '../tournaments/tournament.model.js';
import { getCredentialFor, fetchBroadcast } from '../youtube/youtube.service.js';
import { logAudit } from '../audit/audit.service.js';
import { applyBroadcastLifecycle } from '../matches/matchLifecycle.service.js';

const ensureMatch = async (matchId) => {
  const match = await MatchModel.findById(matchId);
  if (!match) throw ApiError.notFound('Match not found');
  return match;
};

const ensureBroadcastOfMatch = async (matchId, id) => {
  const list = await BroadcastModel.findByMatch(matchId);
  const b = list.find((x) => x.id === id);
  if (!b) throw ApiError.notFound('Broadcast not found for this match');
  return b;
};

/**
 * Look the broadcast up on the tournament's connected channel.
 * Returns { details, verified, warnings }. details is null when not verifiable.
 */
const verifyOnYoutube = async (match, broadcastId) => {
  const warnings = [];
  if (!env.google.isConfigured) {
    warnings.push('YouTube is not configured yet, so the broadcast was saved without checking it on YouTube.');
    return { details: null, verified: false, warnings };
  }
  const tournament = await TournamentModel.findById(match.tournament_id);
  const credential = await getCredentialFor(tournament);
  if (!credential) {
    warnings.push('No YouTube channel is connected, so the broadcast was saved without checking it on YouTube.');
    return { details: null, verified: false, warnings };
  }
  const details = await fetchBroadcast(credential, broadcastId);
  if (!details) {
    throw ApiError.badRequest(
      `Broadcast ${broadcastId} was not found on the connected channel "${credential.youtube_channel_title}".`,
    );
  }
  if (details.match_code_in_title !== match.match_code) {
    warnings.push(
      details.match_code_in_title
        ? `The YouTube title contains code ${details.match_code_in_title}, not ${match.match_code}. Check you picked the right broadcast.`
        : `The YouTube title does not contain [${match.match_code}]. Add it to the title so replays can be matched automatically.`,
    );
  }
  return { details, verified: true, warnings };
};

export const listForMatch = async (matchId) => {
  await ensureMatch(matchId);
  return BroadcastModel.findByMatch(matchId);
};

/** FR-04: associate a YouTube broadcast (and its video / stream IDs) with a match. Idempotent. */
export const link = async (req, matchId, body) => {
  const match = await ensureMatch(matchId);
  const broadcastId = body.youtube_broadcast_id;

  const existing = await BroadcastModel.findByBroadcastId(broadcastId);
  if (existing && existing.match_id !== matchId) {
    throw ApiError.conflict(`This broadcast is already linked to match ${existing.match_code}. Unlink it there first.`);
  }

  const { details, verified, warnings } = await verifyOnYoutube(match, broadcastId);

  const record = {
    match_id: matchId,
    youtube_broadcast_id: broadcastId,
    youtube_stream_id: body.youtube_stream_id ?? details?.youtube_stream_id,
    // Use an explicit video ID if given; otherwise YouTube's broadcast ID doubles as the watch ID.
    youtube_video_id: body.youtube_video_id ?? details?.youtube_video_id ?? broadcastId,
    broadcast_status: details?.broadcast_status,
    title: details?.title,
    privacy_status: details?.privacy_status,
    scheduled_start: details?.scheduled_start,
    actual_start: details?.actual_start,
    actual_end: details?.actual_end,
    is_primary: body.make_primary,
    source: verified ? 'verified' : 'manual',
    linked_by: req.user.id,
    last_checked_at: verified ? new Date() : null,
  };

  const saved = await withTransaction(async (client) => {
    if (body.make_primary) await BroadcastModel.demoteOthers(matchId, broadcastId, client);
    const row = await BroadcastModel.upsert(record, client);
    if (!row) throw ApiError.conflict('This broadcast was just linked to another match.');
    // A verified primary broadcast that is already live/complete moves the match forward right away.
    if (verified && body.make_primary) await applyBroadcastLifecycle(matchId, details.broadcast_status, client);
    await logAudit(
      {
        req,
        action: existing ? 'broadcast.update' : 'broadcast.link',
        entityType: 'match',
        entityId: matchId,
        oldValues: existing
          ? { youtube_video_id: existing.youtube_video_id, youtube_stream_id: existing.youtube_stream_id, is_primary: existing.is_primary }
          : null,
        newValues: { youtube_broadcast_id: broadcastId, youtube_video_id: record.youtube_video_id, verified, primary: body.make_primary },
      },
      client,
    );
    return BroadcastModel.findByBroadcastId(broadcastId, client);
  });

  return { broadcast: saved, warnings };
};

/** Re-read the broadcast from YouTube and update stored lifecycle fields. */
export const refresh = async (req, matchId, id) => {
  const b = await ensureBroadcastOfMatch(matchId, id);
  return link(req, matchId, {
    youtube_broadcast_id: b.youtube_broadcast_id,
    youtube_video_id: b.youtube_video_id,
    youtube_stream_id: b.youtube_stream_id,
    make_primary: b.is_primary,
  });
};

export const makePrimary = async (req, matchId, id) => {
  const b = await ensureBroadcastOfMatch(matchId, id);
  await withTransaction(async (client) => {
    await BroadcastModel.demoteOthers(matchId, b.youtube_broadcast_id, client);
    await BroadcastModel.setPrimary(id, client);
    await logAudit(
      { req, action: 'broadcast.make_primary', entityType: 'match', entityId: matchId, newValues: { youtube_broadcast_id: b.youtube_broadcast_id } },
      client,
    );
  });
  return BroadcastModel.findByMatch(matchId);
};

/** FR-14: change a broadcast association. Not allowed while the match is live on that broadcast. */
export const unlink = async (req, matchId, id) => {
  const match = await ensureMatch(matchId);
  const b = await ensureBroadcastOfMatch(matchId, id);
  if (match.match_status === 'LIVE' && b.is_primary) {
    throw ApiError.badRequest('Cannot unlink the primary broadcast while the match is live.');
  }
  await BroadcastModel.remove(id);
  await logAudit({
    req,
    action: 'broadcast.unlink',
    entityType: 'match',
    entityId: matchId,
    oldValues: { youtube_broadcast_id: b.youtube_broadcast_id, youtube_video_id: b.youtube_video_id, is_primary: b.is_primary },
  });
};
