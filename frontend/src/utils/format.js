const TZ = 'Asia/Kolkata';

export const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString('en-IN', {
        timeZone: TZ,
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString('en-IN', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' }) : '—';

/** ISO string -> value for <input type="datetime-local"> in the browser's local time. */
export const toDateTimeLocal = (value) => {
  if (!value) return '';
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** DATE column (may come back as ISO timestamp) -> YYYY-MM-DD for <input type="date">. */
export const toDateInput = (value) => {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const STAGE_LABELS = {
  league: 'League',
  quarter_final: 'Quarter-final',
  semi_final: 'Semi-final',
  final: 'Final',
  other: 'Other',
};

export const MATCH_STATUS_LABELS = {
  UPCOMING: 'Upcoming',
  LIVE: 'Live',
  ENDED: 'Ended',
  REPLAY_PROCESSING: 'Replay processing',
  REPLAY_AVAILABLE: 'Replay available',
  FAILED: 'Failed',
  UNMATCHED: 'Unmatched',
};

export const TOURNAMENT_STATUS_LABELS = {
  draft: 'Draft',
  upcoming: 'Upcoming',
  ongoing: 'Ongoing',
  completed: 'Completed',
  archived: 'Archived',
};
