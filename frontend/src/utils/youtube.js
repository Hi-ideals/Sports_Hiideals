import toast from 'react-hot-toast';

export const watchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;
export const studioUrl = (id) => `https://studio.youtube.com/video/${id}/livestreaming`;

export const formatDuration = (seconds) => {
  if (!seconds) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

/** Show server-side warnings (e.g. title missing the match code) as toasts. */
export const showWarnings = (warnings) =>
  (warnings || []).forEach((w) => toast(w, { icon: '⚠️', duration: 7000 }));

export const BROADCAST_STATUS_LABELS = {
  created: 'Created',
  ready: 'Ready',
  testStarting: 'Test starting',
  testing: 'Testing',
  liveStarting: 'Going live',
  live: 'Live',
  complete: 'Complete',
  revoked: 'Revoked',
};

export const VIDEO_TYPE_LABELS = {
  full_replay: 'Full replay',
  highlights: 'Highlights',
  interview: 'Interview',
  other: 'Other',
};

/** Replay readiness (match_videos.check_status) for the admin console. */
export const CHECK_STATUS = {
  pending: { label: 'Waiting for check', className: 'bg-slate-100 text-slate-600 ring-slate-200' },
  processing: { label: 'Processing', className: 'bg-amber-50 text-amber-700 ring-amber-200' },
  blocked: { label: 'Blocked', className: 'bg-orange-50 text-orange-700 ring-orange-200' },
  ready: { label: 'Ready', className: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  failed: { label: 'Failed', className: 'bg-rose-50 text-rose-700 ring-rose-200' },
  ignored: { label: 'Ignored', className: 'bg-slate-100 text-slate-500 ring-slate-200' },
};

/** Short, human summary of a sync / check job result. */
export const describeJobResult = (r) => {
  if (!r) return '—';
  if (r.skipped) return r.skipped;
  if (r.error) return `Error: ${r.error}`;
  if ('discovered' in r) {
    return `${r.discovered.length} new, ${r.mapped.length} mapped, ${r.unmatched.length} unmatched`;
  }
  if ('published' in r) {
    return `${r.checked} checked, ${r.published.length} published${r.withdrawn.length ? `, ${r.withdrawn.length} withdrawn` : ''}${r.failed.length ? `, ${r.failed.length} failed` : ''}`;
  }
  if ('changes' in r) return `${r.checked} checked, ${r.changes.length} change(s)`;
  if ('renewed' in r) return `${r.renewed.length} renewed`;
  return 'Done';
};
