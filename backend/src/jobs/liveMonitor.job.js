/**
 * Live monitor (SRS steps 4 & 6, FR-06, FR-08).
 *
 * Every run reads the primary broadcast of each match that is LIVE or about to
 * start, in batches of up to 50 IDs per liveBroadcasts.list call (1 quota unit
 * each), and moves the match to LIVE / ENDED / FAILED from the YouTube lifecycle.
 * Idempotent: running it twice changes nothing the second time.
 */
import env from '../config/env.js';
import { withTransaction } from '../config/db.js';
import * as BroadcastModel from '../modules/broadcasts/broadcast.model.js';
import { getCredentialFor } from '../modules/youtube/youtube.service.js';
import { youtubeGet } from '../modules/youtube/youtube.client.js';
import { mapBroadcast } from '../modules/youtube/youtube.utils.js';
import { applyBroadcastLifecycle } from '../modules/matches/matchLifecycle.service.js';
import { insertSyncLog } from '../modules/youtube/syncLog.model.js';

export const LIVE_MONITOR_JOB = 'live-monitor';

const chunk = (arr, size) => Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

export const runLiveMonitor = async () => {
  if (!env.google.isConfigured) return { skipped: 'YouTube is not configured' };

  const candidates = await BroadcastModel.findMonitorCandidates(env.jobs.liveLookaheadHours);
  if (!candidates.length) return { checked: 0, changes: [] };

  // Group broadcasts by the channel credential that can read them.
  const groups = new Map();
  const unreadable = [];
  for (const c of candidates) {
    const credential = await getCredentialFor({ youtube_channel_id: c.youtube_channel_id });
    if (!credential || credential.status === 'revoked') {
      unreadable.push(c.match_code);
      continue;
    }
    if (!groups.has(credential.id)) groups.set(credential.id, { credential, items: [] });
    groups.get(credential.id).items.push(c);
  }

  const changes = [];
  const missing = [];
  const errors = [];
  let quotaUsed = 0;

  for (const { credential, items } of groups.values()) {
    for (const batch of chunk(items, 50)) {
      let data;
      try {
        quotaUsed += 1;
        data = await youtubeGet(credential, 'liveBroadcasts', {
          part: 'id,snippet,status,contentDetails',
          id: batch.map((b) => b.youtube_broadcast_id).join(','),
          maxResults: 50,
        });
      } catch (err) {
        errors.push(`${credential.youtube_channel_title}: ${err.message}`);
        continue;
      }

      const byId = Object.fromEntries((data.items || []).map((i) => [i.id, mapBroadcast(i)]));
      for (const row of batch) {
        const details = byId[row.youtube_broadcast_id];
        if (!details) {
          missing.push(row.match_code);
          continue;
        }
        const result = await withTransaction(async (db) => {
          await BroadcastModel.updateFromYoutube(row.id, details, db);
          return applyBroadcastLifecycle(row.match_id, details.broadcast_status, db);
        });
        if (result.changed) {
          changes.push({ match_code: row.match_code, from: result.from, to: result.to, lifecycle: details.broadcast_status });
        }
      }
      const missingIds = batch.filter((b) => !byId[b.youtube_broadcast_id]).map((b) => b.id);
      if (missingIds.length) await BroadcastModel.touchChecked(missingIds);
    }
  }

  const result = { checked: candidates.length, changes, missing, unreadable, errors, quota_used: quotaUsed };

  // Keep the sync log meaningful: record runs that changed something or had problems.
  if (changes.length || missing.length || errors.length || unreadable.length) {
    const status = errors.length ? (changes.length ? 'partial' : 'failed') : 'success';
    const parts = [
      changes.length && `${changes.length} status change(s): ${changes.map((c) => `${c.match_code} ${c.from}→${c.to}`).join(', ')}`,
      missing.length && `broadcast not found on YouTube for ${missing.join(', ')}`,
      unreadable.length && `no connected channel for ${unreadable.join(', ')}`,
      errors.length && errors.join('; '),
    ].filter(Boolean);
    await insertSyncLog({ syncType: 'broadcast_poll', status, message: parts.join(' | '), quotaUsed, details: result });
  }
  return result;
};
