/**
 * Phase 4 job names. The handlers live in the modules they belong to:
 *   replay-sync    modules/videos/replay.service.js runReplaySync   (playlist scan + mapping)
 *   archive-check  modules/videos/replay.service.js runArchiveCheck (readiness + publish + retries)
 *   push-renew     modules/youtube/push.service.js  runPushRenew    (WebSub lease renewal)
 */
export const REPLAY_SYNC_JOB = 'replay-sync';
export const ARCHIVE_CHECK_JOB = 'archive-check';
export const PUSH_RENEW_JOB = 'push-renew';
