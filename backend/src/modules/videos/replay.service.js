/**
 * Replay automation (SRS steps 7-9, FR-09 .. FR-15).
 *
 *  discovery     Scan the channel's uploads playlist (and tournament playlists) for
 *                new videos, read them with videos.list and map each one to a match:
 *                  1. its ID is a match's broadcast ID  -> full_replay of that match
 *                  2. its title has a known match code  -> that match
 *                  3. code-like title / live stream in a tournament window -> unmatched queue
 *                  4. anything else -> stored as "ignored" so it is not read again
 *  archive check Re-read every linked video that is due and decide:
 *                  ready      -> publish (unless an admin unpublished it), match REPLAY_AVAILABLE
 *                  processing -> retry with backoff, match REPLAY_PROCESSING
 *                  blocked    -> private / not embeddable: recheck every 30 min, never public
 *                  failed     -> stop, match FAILED (admin can retry)
 *                A published video that later fails a check is withdrawn at once.
 *
 * Everything is idempotent: running a job twice, or a push notification arriving
 * twice, never duplicates a row or a status change.
 */
import env from '../../config/env.js';
import { withTransaction } from '../../config/db.js';
import * as ReplayModel from './replay.model.js';
import * as OAuthModel from '../youtube/oauth.model.js';
import { getCredentialFor, fetchVideos } from '../youtube/youtube.service.js';
import { youtubeGet } from '../youtube/youtube.client.js';
import { inferVideoType } from '../youtube/youtube.utils.js';
import { insertSyncLog } from '../youtube/syncLog.model.js';
import { evaluateReadiness } from './video.eligibility.js';
import { autoTransition, demoteReplay, failReplay } from '../matches/matchLifecycle.service.js';
import { MATCH_STATUS as S } from '../matches/match.constants.js';
import { getQuotaState } from '../monitoring/quota.service.js';

const MIN = 60 * 1000;
const READY_RECHECK_MIN = 6 * 60; // published videos are re-verified every 6 h
const BLOCKED_RECHECK_MIN = 30;
const LIVE_RECHECK_MIN = 10; // still live / upcoming: not an attempt
const MISSING_MAX_ATTEMPTS = 3;
const API_ERROR_POSTPONE_MIN = 10;

const inMinutes = (m) => new Date(Date.now() + m * MIN);
/** 1, 2, 4, 8, 16, 32, 60, 60 … minutes */
export const backoffMinutes = (attempt) => Math.min(60, 2 ** Math.max(0, attempt - 1));

const chunk = (arr, size) => Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

// ================================================================ readiness decision (pure)

/**
 * Decide what to do with a video after reading it from YouTube.
 * `row` is the stored row, `details` the fresh mapVideo() result.
 * Returns the columns to save plus the match effect.
 */
export const decideCheck = (row, details, maxAttempts = env.jobs.replayMaxAttempts) => {
  const merged = { ...row, ...details, last_checked_at: new Date() };
  const { state, reasons } = evaluateReadiness(merged);
  const stillLive = ['live', 'upcoming'].includes(merged.live_broadcast_content);

  let checkStatus = state;
  let attempts = row.check_attempts ?? 0;
  let next = null;
  let publish = false;
  let blockReason = reasons.join('; ') || null;

  switch (state) {
    case 'ready':
      attempts = 0;
      next = inMinutes(READY_RECHECK_MIN);
      publish = row.auto_publish !== false;
      if (!publish) blockReason = 'Unpublished by an admin (automatic publishing is off for this video)';
      break;
    case 'processing':
      if (stillLive) {
        next = inMinutes(LIVE_RECHECK_MIN);
      } else {
        attempts += 1;
        if (attempts >= maxAttempts) {
          checkStatus = 'failed';
          blockReason = `Still not ready after ${attempts} checks: ${blockReason}`;
        } else {
          next = inMinutes(backoffMinutes(attempts));
        }
      }
      break;
    case 'blocked':
      next = inMinutes(BLOCKED_RECHECK_MIN);
      break;
    default: // failed
      break;
  }

  return {
    save: {
      ...details,
      raw_snapshot: details,
      check_status: checkStatus,
      check_attempts: attempts,
      next_check_at: next,
      block_reason: publish ? null : blockReason,
      last_error: null,
      is_published: publish,
    },
    state: checkStatus,
    stillLive,
    publish,
    reason: blockReason,
  };
};

/** Apply a full replay's new state to its match. Returns the transition or null. */
const applyMatchEffect = async (row, { state, publish, stillLive, reason }, db) => {
  if (row.video_type !== 'full_replay') return null;

  if (publish) return autoTransition(row.match_id, S.REPLAY_AVAILABLE, null, db);

  const keepsReplay = await ReplayModel.hasOtherPublishedReplay(row.match_id, row.id, db);
  if (keepsReplay) return null;

  if (state === 'failed') return failReplay(row.match_id, `Replay failed: ${reason}`, db);

  if (row.is_published) {
    // Was public, now is not: withdraw from the match page.
    const r = await demoteReplay(row.match_id, `Replay withdrawn: ${reason}`, db);
    if (r.changed) return r;
  }
  if (!stillLive) return autoTransition(row.match_id, S.REPLAY_PROCESSING, null, db);
  return null;
};

// ================================================================ archive check

const credentialCache = () => {
  const cache = new Map();
  return async (channelId) => {
    const key = channelId || '';
    if (!cache.has(key)) cache.set(key, await getCredentialFor({ youtube_channel_id: channelId || null }));
    return cache.get(key);
  };
};

/** Read the given rows from YouTube and apply the publishing rules. */
const checkRows = async (rows) => {
  const result = { checked: 0, published: [], withdrawn: [], failed: [], changes: [], errors: [], quota_used: 0 };
  if (!rows.length) return result;

  const credentialFor = credentialCache();
  const groups = new Map();
  for (const row of rows) {
    const credential = await credentialFor(row.tournament_channel_id);
    if (!credential) {
      result.errors.push(`${row.match_code}: no connected YouTube channel`);
      await ReplayModel.postpone([row.id], 30, 'No connected YouTube channel');
      continue;
    }
    if (!groups.has(credential.id)) groups.set(credential.id, { credential, rows: [] });
    groups.get(credential.id).rows.push(row);
  }

  for (const { credential, rows: groupRows } of groups.values()) {
    for (const batch of chunk(groupRows, 50)) {
      let details;
      try {
        result.quota_used += 1;
        details = await fetchVideos(credential, batch.map((r) => r.youtube_video_id));
      } catch (err) {
        result.errors.push(`${credential.youtube_channel_title}: ${err.message}`);
        await ReplayModel.postpone(batch.map((r) => r.id), API_ERROR_POSTPONE_MIN, err.message);
        continue;
      }

      for (const row of batch) {
        result.checked += 1;
        const d = details[row.youtube_video_id];
        const outcome = await withTransaction(async (db) => {
          if (!d) {
            const attempts = (row.check_attempts ?? 0) + 1;
            const failed = attempts >= MISSING_MAX_ATTEMPTS;
            const reason = 'Video not found on YouTube (deleted, or not visible to the connected channel)';
            await ReplayModel.saveMissing(
              row.id,
              { check_status: failed ? 'failed' : 'processing', check_attempts: attempts, next_check_at: failed ? null : inMinutes(LIVE_RECHECK_MIN), reason },
              db,
            );
            const decision = { state: failed ? 'failed' : 'processing', publish: false, stillLive: false, reason };
            return { decision, transition: await applyMatchEffect(row, decision, db) };
          }
          const decision = decideCheck(row, d);
          await ReplayModel.saveCheck(row.id, decision.save, db);
          return { decision, transition: await applyMatchEffect(row, decision, db) };
        });

        const label = `${row.match_code} ${row.youtube_video_id}`;
        if (outcome.decision.publish && !row.is_published) result.published.push(label);
        if (!outcome.decision.publish && row.is_published) result.withdrawn.push(label);
        if (outcome.decision.state === 'failed' && row.check_status !== 'failed') result.failed.push(label);
        if (outcome.transition?.changed) {
          result.changes.push({ match_code: row.match_code, from: outcome.transition.from, to: outcome.transition.to });
        }
      }
    }
  }
  return result;
};

const logCheck = async (result, trigger) => {
  const { published, withdrawn, failed, changes, errors } = result;
  if (!published.length && !withdrawn.length && !failed.length && !changes.length && !errors.length) return;
  const parts = [
    published.length && `published ${published.join(', ')}`,
    withdrawn.length && `withdrawn ${withdrawn.join(', ')}`,
    failed.length && `failed ${failed.join(', ')}`,
    changes.length && `status ${changes.map((c) => `${c.match_code} ${c.from}→${c.to}`).join(', ')}`,
    errors.length && errors.join('; '),
  ].filter(Boolean);
  await insertSyncLog({
    syncType: trigger === 'notification' ? 'notification' : 'archive_check',
    status: errors.length ? (published.length || changes.length ? 'partial' : 'failed') : 'success',
    message: parts.join(' | '),
    videosFound: published.length,
    quotaUsed: result.quota_used,
    details: result,
  });
};

/** Job: check every linked video whose next check is due. */
export const runArchiveCheck = async ({ trigger } = {}) => {
  if (!env.google.isConfigured) return { skipped: 'YouTube is not configured' };
  const seeded = await ReplayModel.seedBroadcastReplays();
  const due = await ReplayModel.findDue();
  const result = await checkRows(due);
  result.seeded = seeded.length;
  await logCheck(result, trigger);
  return result;
};

/** Check specific video rows right now (admin "check now", link, push notification). */
export const checkVideosNow = async (ids, trigger = 'manual') => {
  if (!env.google.isConfigured || !ids.length) return null;
  const result = await checkRows(await ReplayModel.findForCheck(ids));
  await logCheck(result, trigger);
  return result;
};

// ================================================================ discovery

const isoDay = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));

/** Tournament a stray live stream (or code-like title) most likely belongs to. */
const guessTournament = (tournaments, video) => {
  const code = video.match_code_in_title;
  if (code) {
    const prefix = code.split('-M')[0];
    const t = tournaments.find((x) => x.code_prefix === prefix);
    if (t) return t;
  }
  if (!video.was_live_stream || !video.youtube_published_at) return null;
  const day = isoDay(new Date(video.youtube_published_at));
  return (
    tournaments.find((t) => {
      if (!t.start_date) return false;
      const start = new Date(`${isoDay(t.start_date)}T00:00:00Z`);
      start.setUTCDate(start.getUTCDate() - 1);
      const end = t.end_date ? new Date(`${isoDay(t.end_date)}T00:00:00Z`) : null;
      if (end) end.setUTCDate(end.getUTCDate() + 2);
      const at = new Date(`${day}T00:00:00Z`);
      return at >= start && (!end || at <= end);
    }) ?? null
  );
};

/**
 * Read these video IDs from YouTube and map / store them.
 * Returns { discovered: [...], mapped: [...], unmatched: [...], quota_used }.
 */
export const discoverVideos = async (credential, videoIds, tournaments) => {
  const out = { discovered: [], mapped: [], unmatched: [], ignored: 0, quota_used: 0 };
  const ids = [...new Set(videoIds)];
  if (!ids.length) return out;

  out.quota_used += Math.ceil(ids.length / 50);
  const details = await fetchVideos(credential, ids);
  const found = Object.values(details).filter((d) => !d.channel_id || d.channel_id === credential.youtube_channel_id);

  const [byBroadcast, byCode, known] = await Promise.all([
    ReplayModel.findMatchesByBroadcastVideo(found.map((d) => d.youtube_video_id)),
    ReplayModel.findMatchesByCode([...new Set(found.map((d) => d.match_code_in_title).filter(Boolean))]),
    ReplayModel.findKnown(found.map((d) => d.youtube_video_id)),
  ]);
  const broadcastMap = new Map();
  for (const b of byBroadcast) {
    broadcastMap.set(b.youtube_video_id, b);
    broadcastMap.set(b.youtube_broadcast_id, b);
  }
  const codeMap = new Map(byCode.map((m) => [m.match_code, m]));
  const knownMap = new Map(known.map((k) => [k.youtube_video_id, k]));

  for (const d of found) {
    const viaBroadcast = broadcastMap.get(d.youtube_video_id);
    const viaCode = d.match_code_in_title ? codeMap.get(d.match_code_in_title) : null;
    const target = viaBroadcast
      ? { ...viaBroadcast, video_type: 'full_replay' }
      : viaCode
        ? { ...viaCode, video_type: inferVideoType(d) }
        : null;
    const k = knownMap.get(d.youtube_video_id);

    if (k) {
      // Already stored. Only an unmatched row nobody has touched may be mapped automatically.
      if (target && !k.match_id && !k.admin_locked) {
        const row = await ReplayModel.claimUnmatched(d.youtube_video_id, target.match_id, target.tournament_id, target.video_type);
        if (row) out.mapped.push(`${d.youtube_video_id}→${target.match_code}`);
      }
      continue;
    }

    if (target) {
      const row = await ReplayModel.insertDiscovered({
        ...d,
        raw_snapshot: d,
        match_id: target.match_id,
        tournament_id: target.tournament_id,
        video_type: target.video_type,
        check_status: 'pending',
      });
      if (row) out.discovered.push(`${d.youtube_video_id}→${target.match_code}`);
      continue;
    }

    const tournament = guessTournament(tournaments, d);
    const candidate = Boolean(d.match_code_in_title) || Boolean(d.was_live_stream && tournament);
    const row = await ReplayModel.insertDiscovered({
      ...d,
      raw_snapshot: d,
      match_id: null,
      tournament_id: tournament?.id ?? null,
      video_type: inferVideoType(d),
      check_status: candidate ? 'pending' : 'ignored',
      block_reason: candidate
        ? d.match_code_in_title
          ? `No fixture has match code ${d.match_code_in_title}`
          : 'Live stream during the tournament without a match code in its title'
        : 'Not related to a tournament fixture',
    });
    if (row && candidate) out.unmatched.push(d.youtube_video_id);
    else if (row) out.ignored += 1;
  }
  return out;
};

/** The channel's "uploads" playlist (cached on the credential). */
const getUploadsPlaylist = async (credential, quota) => {
  if (credential.uploads_playlist_id) return credential.uploads_playlist_id;
  quota.used += 1;
  const data = await youtubeGet(credential, 'channels', { part: 'contentDetails', id: credential.youtube_channel_id });
  const id = data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads ?? null;
  if (id) await ReplayModel.saveUploadsPlaylist(credential.id, id);
  return id;
};

/**
 * Collect video IDs from a playlist that still need a look:
 * new ones, plus unmatched ones nobody has mapped yet (their title may have changed).
 * The uploads playlist is newest-first, so it stops at known / old videos.
 */
const scanPlaylist = async (credential, playlistId, { ordered, cutoff, quota }) => {
  const ids = [];
  let pageToken;
  for (let page = 0; page < env.jobs.replaySyncMaxPages; page += 1) {
    quota.used += 1;
    const data = await youtubeGet(credential, 'playlistItems', {
      part: 'contentDetails',
      playlistId,
      maxResults: 50,
      ...(pageToken && { pageToken }),
    });
    const items = (data.items || [])
      .map((i) => ({ id: i.contentDetails?.videoId, at: i.contentDetails?.videoPublishedAt }))
      .filter((i) => i.id);
    const known = new Map((await ReplayModel.findKnown(items.map((i) => i.id))).map((k) => [k.youtube_video_id, k]));

    let reachedOld = false;
    for (const item of items) {
      if (ordered && item.at && new Date(item.at) < cutoff) {
        reachedOld = true;
        continue;
      }
      const k = known.get(item.id);
      if (!k || (!k.match_id && !k.admin_locked && k.check_status !== 'ignored')) ids.push(item.id);
    }
    const allKnown = items.length > 0 && items.every((i) => known.has(i.id));
    pageToken = data.nextPageToken;
    if (!pageToken || reachedOld || (ordered && allKnown)) break;
  }
  return ids;
};

/** Job: discover new videos on every connected channel and tournament playlist. */
export const runReplaySync = async () => {
  if (!env.google.isConfigured) return { skipped: 'YouTube is not configured' };
  // Protect the live telecast: discovery is the first thing to pause when quota runs low.
  const budget = await getQuotaState();
  if (budget.level === 'critical' || budget.level === 'exhausted') {
    return {
      skipped: `YouTube quota at ${budget.percent}%: discovery paused until ${budget.resets_at.toISOString()} (live monitor and replay checks continue)`,
    };
  }
  const tournaments = await ReplayModel.findScanTournaments();
  if (!tournaments.length) return { skipped: 'No active tournaments' };

  const credentials = await OAuthModel.findActive();
  if (!credentials.length) return { skipped: 'No YouTube channel connected' };

  // Do not look further back than the earliest tournament start (minus 2 days), or 30 days.
  const starts = tournaments.map((t) => t.start_date).filter(Boolean).map((d) => new Date(`${isoDay(d)}T00:00:00Z`));
  const cutoff = starts.length ? new Date(Math.min(...starts) - 2 * 86400000) : new Date(Date.now() - 30 * 86400000);

  const quota = { used: 0 };
  const total = { scanned_playlists: 0, discovered: [], mapped: [], unmatched: [], ignored: 0, errors: [] };

  for (const credential of credentials) {
    try {
      const playlists = [];
      const uploads = await getUploadsPlaylist(credential, quota);
      if (uploads) playlists.push({ id: uploads, ordered: true });
      for (const t of tournaments) {
        const owner = t.youtube_channel_id || credentials[0].youtube_channel_id;
        if (t.youtube_playlist_id && owner === credential.youtube_channel_id) {
          playlists.push({ id: t.youtube_playlist_id, ordered: false });
        }
      }

      const ids = [];
      for (const p of playlists) {
        try {
          ids.push(...(await scanPlaylist(credential, p.id, { ordered: p.ordered, cutoff, quota })));
          total.scanned_playlists += 1;
        } catch (err) {
          total.errors.push(`playlist ${p.id}: ${err.message}`);
        }
      }

      const r = await discoverVideos(credential, ids, tournaments);
      quota.used += r.quota_used;
      total.discovered.push(...r.discovered);
      total.mapped.push(...r.mapped);
      total.unmatched.push(...r.unmatched);
      total.ignored += r.ignored;
    } catch (err) {
      total.errors.push(`${credential.youtube_channel_title}: ${err.message}`);
    }
  }

  const result = { ...total, quota_used: quota.used };
  if (total.discovered.length || total.mapped.length || total.unmatched.length || total.errors.length) {
    const parts = [
      total.discovered.length && `new ${total.discovered.join(', ')}`,
      total.mapped.length && `mapped ${total.mapped.join(', ')}`,
      total.unmatched.length && `${total.unmatched.length} unmatched video(s) need an admin`,
      total.errors.length && total.errors.join('; '),
    ].filter(Boolean);
    await insertSyncLog({
      syncType: 'playlist_scan',
      status: total.errors.length ? (total.discovered.length ? 'partial' : 'failed') : 'success',
      message: parts.join(' | '),
      videosFound: total.discovered.length + total.mapped.length + total.unmatched.length,
      quotaUsed: quota.used,
      details: result,
    });
  }
  return result;
};

/**
 * A push notification said this video was created / changed / deleted.
 * Known and linked -> check it now. Otherwise -> run discovery for it.
 */
export const handleVideoChange = async (credential, videoId) => {
  const [known] = await ReplayModel.findKnown([videoId]);
  if (known?.match_id) {
    const r = await checkVideosNow([known.id], 'notification');
    return `checked (${r?.checked ?? 0})`;
  }
  if (known?.admin_locked) return 'unmatched / ignored by an admin: left alone';

  const tournaments = await ReplayModel.findScanTournaments();
  if (!tournaments.length) return 'no active tournaments';
  // New video, or an unmatched / auto-ignored one whose title may now carry a match code.
  const r = await discoverVideos(credential, [videoId], tournaments);
  if (r.discovered.length || r.mapped.length) {
    const [row] = await ReplayModel.findKnown([videoId]);
    if (row?.match_id) await checkVideosNow([row.id], 'notification');
  }
  return [
    r.discovered.length && `discovered ${r.discovered.join(', ')}`,
    r.mapped.length && `mapped ${r.mapped.join(', ')}`,
    r.unmatched.length && 'added to unmatched queue',
  ].filter(Boolean).join('; ') || 'not related to a fixture';
};
