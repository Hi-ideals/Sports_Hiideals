export const MATCH_STATUS = Object.freeze({
  UPCOMING: 'UPCOMING',
  LIVE: 'LIVE',
  ENDED: 'ENDED',
  REPLAY_PROCESSING: 'REPLAY_PROCESSING',
  REPLAY_AVAILABLE: 'REPLAY_AVAILABLE',
  FAILED: 'FAILED',
  UNMATCHED: 'UNMATCHED',
});

export const MATCH_STATUSES = Object.values(MATCH_STATUS);

/** Admin-only states: never shown to public visitors as-is. */
export const ADMIN_ONLY_STATUSES = [MATCH_STATUS.FAILED, MATCH_STATUS.UNMATCHED];

/** Groups used by the public match centre tabs. */
export const STATUS_GROUPS = Object.freeze({
  upcoming: [MATCH_STATUS.UPCOMING],
  live: [MATCH_STATUS.LIVE],
  completed: [MATCH_STATUS.ENDED, MATCH_STATUS.REPLAY_PROCESSING, MATCH_STATUS.REPLAY_AVAILABLE],
});

export const MATCH_STAGES = ['league', 'quarter_final', 'semi_final', 'final', 'other'];
