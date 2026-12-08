import env from '../../config/env.js';
import ApiError from '../../utils/ApiError.js';
import * as VideoModel from './video.model.js';
import * as MatchModel from '../matches/match.model.js';
import * as TournamentModel from '../tournaments/tournament.model.js';
import { getCredentialFor, fetchVideos } from '../youtube/youtube.service.js';
import { evaluateEligibility } from './video.eligibility.js';
import { logAudit } from '../audit/audit.service.js';
import * as ReplayModel from './replay.model.js';
import { checkVideosNow } from './replay.service.js';
import { demoteReplay, reopenForReplayRetry } from '../matches/matchLifecycle.service.js';
import { withTransaction } from '../../config/db.js';

const withEligibility = (v) => ({ ...v, eligibility: evaluateEligibility(v) });

/** A check that could not reach YouTube (quota, outage) is postponed, not thrown: tell the admin. */
const checkErrors = (result) =>
  (result?.errors ?? []).map((e) => `Could not check on YouTube now, it will retry automatically: ${e}`);

const ensureMatch = async (matchId, isStaff = true) => {
  const match = await MatchModel.findById(matchId);
  if (!match || (!isStaff && match.tournament_status === 'draft')) throw ApiError.notFound('Match not found');
  return match;
};

const ensureVideoOfMatch = async (matchId, id) => {
  const v = await VideoModel.findById(id);
  if (!v || v.match_id !== matchId) throw ApiError.notFound('Video not found for this match');
  return v;
};

/** Read the video from the connected channel. Returns { details, warnings }. */
const lookUpOnYoutube = async (match, videoId) => {
  const warnings = [];
  if (!env.google.isConfigured) {
    warnings.push('YouTube is not configured yet, so video details could not be loaded. It stays unpublished.');
    return { details: null, warnings };
  }
  const tournament = await TournamentModel.findById(match.tournament_id);
  const credential = await getCredentialFor(tournament);
  if (!credential) {
    warnings.push('No YouTube channel is connected, so video details could not be loaded. It stays unpublished.');
    return { details: null, warnings };
  }
  const details = (await fetchVideos(credential, [videoId]))[videoId];
  if (!details) throw ApiError.badRequest(`Video ${videoId} was not found on YouTube or is not accessible.`);
  if (details.channel_id && details.channel_id !== credential.youtube_channel_id) {
    warnings.push('This video belongs to a different YouTube channel than the connected one.');
  }
  if (details.match_code_in_title && details.match_code_in_title !== match.match_code) {
    warnings.push(`The video title contains code ${details.match_code_in_title}, not ${match.match_code}.`);
  }
  return { details, warnings };
};

/** Staff see every linked video with its publishing checks; visitors only see published ones. */
export const listForMatch = async (matchId, isStaff) => {
  await ensureMatch(matchId, isStaff);
  if (!isStaff) return VideoModel.findPublishedByMatch(matchId);
  return (await VideoModel.findByMatch(matchId)).map(withEligibility);
};

/**
 * Link a YouTube video (replay, highlights, …) to a match. Also used to map an
 * unmatched video. It is never published here: publishing is the Phase 4 gate.
 */
export const link = async (req, matchId, { youtube_video_id: videoId, video_type }, { isRefresh = false } = {}) => {
  const match = await ensureMatch(matchId);

  const existing = await VideoModel.findByYoutubeId(videoId);
  if (existing?.match_id && existing.match_id !== matchId) {
    throw ApiError.conflict(`This video is already linked to match ${existing.match_code}. Unlink it there first.`);
  }

  const { details, warnings } = await lookUpOnYoutube(match, videoId);
  const record = {
    ...(details ?? {}),
    match_id: matchId,
    tournament_id: match.tournament_id,
    youtube_video_id: videoId,
    video_type,
    last_checked_at: details ? new Date() : undefined, // keep the previous check time if not re-verified
    raw_snapshot: details,
    source: details ? 'verified' : 'manual',
    linked_by: req.user.id,
  };
  record.block_reason = evaluateEligibility({ ...existing, ...record }).reasons.join('; ') || null;

  const row = await VideoModel.upsert(record);
  if (!row) throw ApiError.conflict('This video was just linked to another match.');

  // Phase 4: an admin decided this mapping, so discovery must never change it.
  // Check it now; it is published automatically as soon as it passes every check.
  // A refresh keeps an admin's "unpublish"; a new link turns automatic publishing on.
  await ReplayModel.resetForCheck(row.id, {
    adminLocked: true,
    autoPublish: isRefresh ? undefined : true,
    wasLive: details?.was_live_stream,
    youtubePublishedAt: details?.youtube_published_at,
  });
  if (details) {
    try {
      warnings.push(...checkErrors(await checkVideosNow([row.id], 'manual')));
    } catch (err) {
      warnings.push(`Readiness check will retry in the background: ${err.message}`);
    }
  }

  await logAudit({
    req,
    action: existing ? (existing.match_id ? 'video.update' : 'video.map_unmatched') : 'video.link',
    entityType: 'match',
    entityId: matchId,
    oldValues: existing ? { match_id: existing.match_id, video_type: existing.video_type } : null,
    newValues: { youtube_video_id: videoId, video_type, verified: Boolean(details) },
  });

  return { video: withEligibility(await VideoModel.findById(row.id)), warnings };
};

export const refresh = async (req, matchId, id) => {
  const v = await ensureVideoOfMatch(matchId, id);
  return link(req, matchId, { youtube_video_id: v.youtube_video_id, video_type: v.video_type }, { isRefresh: true });
};

/** If this published full replay leaves the match, the match page must stop showing it. */
const withdrawFromMatch = async (v, reason, db) => {
  if (!v.is_published || v.video_type !== 'full_replay') return;
  if (await ReplayModel.hasOtherPublishedReplay(v.match_id, v.id, db)) return;
  await demoteReplay(v.match_id, reason, db);
};

/** FR-14: remove a wrong mapping. The video goes back to the unmatched queue. */
export const unlink = async (req, matchId, id) => {
  const v = await ensureVideoOfMatch(matchId, id);
  await withTransaction(async (db) => {
    await withdrawFromMatch(v, `Replay unlinked by ${req.user.name}`, db);
    await VideoModel.unlink(id, db);
  });
  await logAudit({
    req,
    action: 'video.unlink',
    entityType: 'match',
    entityId: matchId,
    oldValues: { youtube_video_id: v.youtube_video_id, video_type: v.video_type, was_published: v.is_published },
  });
};

// ================================================================ Phase 4 admin actions

/** Take a video off the match page and stop automation from publishing it again. */
export const unpublish = async (req, matchId, id) => {
  const v = await ensureVideoOfMatch(matchId, id);
  await withTransaction(async (db) => {
    await withdrawFromMatch(v, `Replay unpublished by ${req.user.name}`, db);
    await ReplayModel.unpublish(id, 'Unpublished by an admin (automatic publishing is off for this video)', db);
  });
  await logAudit({
    req,
    action: 'video.unpublish',
    entityType: 'match',
    entityId: matchId,
    oldValues: { youtube_video_id: v.youtube_video_id, was_published: v.is_published },
  });
  return withEligibility(await VideoModel.findById(id));
};

/**
 * Check again from scratch and turn automatic publishing back on
 * (used for failed / blocked videos and to re-publish after an unpublish).
 */
export const retry = async (req, matchId, id) => {
  const v = await ensureVideoOfMatch(matchId, id);
  await ReplayModel.resetForCheck(id, { adminLocked: v.admin_locked, autoPublish: true });
  if (v.video_type === 'full_replay') await reopenForReplayRetry(req, matchId);
  const warnings = [];
  if (!env.google.isConfigured) warnings.push('YouTube is not configured, so the video cannot be checked yet.');
  else {
    try {
      warnings.push(...checkErrors(await checkVideosNow([id], 'manual')));
    } catch (err) {
      warnings.push(`Check failed, it will retry in the background: ${err.message}`);
    }
  }
  await logAudit({
    req,
    action: 'video.retry',
    entityType: 'match',
    entityId: matchId,
    oldValues: { youtube_video_id: v.youtube_video_id, check_status: v.check_status, auto_publish: v.auto_publish },
  });
  return { video: withEligibility(await VideoModel.findById(id)), warnings };
};

// ---------------------------------------------------------------- replay queues (admin)

export const queueSummary = () => ReplayModel.queueCounts();

export const listQueue = async ({ queue, tournament_id: tournamentId, search, page, limit }) => {
  const { rows, total } = await ReplayModel.listQueue({
    queue,
    tournamentId,
    search,
    limit,
    offset: (page - 1) * limit,
  });
  return { data: rows.map(withEligibility), meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 } };
};

const ensureVideo = async (id) => {
  const v = await VideoModel.findById(id);
  if (!v) throw ApiError.notFound('Video not found');
  return v;
};

/** FR-14: map a video from the unmatched (or ignored) queue to a match. */
export const mapToMatch = async (req, id, { match_id: matchId, video_type }) => {
  const v = await ensureVideo(id);
  if (v.match_id && v.match_id !== matchId) {
    throw ApiError.conflict(`This video is already linked to match ${v.match_code}. Unlink it there first.`);
  }
  return link(req, matchId, { youtube_video_id: v.youtube_video_id, video_type: video_type ?? v.video_type });
};

/** Dismiss an unmatched video (or bring an ignored one back to the queue). */
export const setIgnored = async (req, id, ignored) => {
  const v = await ensureVideo(id);
  if (v.match_id) throw ApiError.badRequest('Only unmatched videos can be ignored. Unlink it from its match first.');
  await ReplayModel.setIgnored(id, ignored);
  await logAudit({
    req,
    action: ignored ? 'video.ignore' : 'video.unignore',
    entityType: 'video',
    entityId: id,
    newValues: { youtube_video_id: v.youtube_video_id },
  });
  return withEligibility(await VideoModel.findById(id));
};
