import { MATCH_STATUS_LABELS, TOURNAMENT_STATUS_LABELS } from '../../utils/format';

const MATCH_STYLES = {
  UPCOMING: { cls: 'bg-sky-50 text-sky-700 ring-sky-200', dot: 'bg-sky-500' },
  LIVE: { cls: 'bg-live-gradient text-white ring-transparent shadow-[0_4px_14px_-4px_rgb(255_31_75/0.7)]', dot: 'bg-white' },
  ENDED: { cls: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400' },
  REPLAY_PROCESSING: { cls: 'bg-amber-50 text-amber-700 ring-amber-200', dot: 'bg-amber-500 animate-pulse' },
  REPLAY_AVAILABLE: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  FAILED: { cls: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500' },
  UNMATCHED: { cls: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500' },
};

const TOURNAMENT_STYLES = {
  draft: { cls: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-400' },
  upcoming: { cls: 'bg-sky-50 text-sky-700 ring-sky-200', dot: 'bg-sky-500' },
  ongoing: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500 animate-pulse' },
  completed: { cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200', dot: 'bg-indigo-500' },
  archived: { cls: 'bg-slate-100 text-slate-500 ring-slate-200', dot: 'bg-slate-300' },
};

const base = 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset whitespace-nowrap';

export function MatchStatusBadge({ status }) {
  const s = MATCH_STYLES[status] || MATCH_STYLES.ENDED;
  return (
    <span className={`${base} ${s.cls}`}>
      {status === 'LIVE' ? (
        <span className="relative flex size-1.5">
          <span className="absolute inset-0 animate-live-ping rounded-full bg-white" />
          <span className="relative size-1.5 rounded-full bg-white" />
        </span>
      ) : (
        <span className={`size-1.5 rounded-full ${s.dot}`} />
      )}
      {MATCH_STATUS_LABELS[status] || status}
    </span>
  );
}

export function TournamentStatusBadge({ status }) {
  const s = TOURNAMENT_STYLES[status] || TOURNAMENT_STYLES.draft;
  return (
    <span className={`${base} ${s.cls}`}>
      <span className={`size-1.5 rounded-full ${s.dot}`} />
      {TOURNAMENT_STATUS_LABELS[status] || status}
    </span>
  );
}
