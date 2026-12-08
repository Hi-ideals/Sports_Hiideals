import { Link } from 'react-router-dom';
import { Play, ChevronRight } from 'lucide-react';
import TeamAvatar from '../TeamAvatar';
import StatusTag from './StatusTag';
import { STAGE_LABELS } from '../../utils/format';
import { timeLabel } from '../../utils/media';

/** One fixture in the schedule list. */
export default function ScheduleRow({ match, index = 0 }) {
  const live = match.match_status === 'LIVE';
  const playable = Boolean(match.player);
  return (
    <Link
      to={`/match/${match.match_code}`}
      className="group relative flex animate-fade-up items-center gap-3 overflow-hidden rounded-2xl glass p-3 transition duration-300 hover:-translate-y-0.5 hover:bg-white/10 sm:gap-5 sm:p-4"
      style={{ animationDelay: `${Math.min(index, 10) * 50}ms` }}
    >
      <span className={`absolute inset-y-0 left-0 w-1 transition-all duration-300 group-hover:w-1.5 ${live ? 'bg-live-gradient' : 'bg-aurora opacity-0 group-hover:opacity-100'}`} />

      <div className="w-[4.5rem] shrink-0 text-center sm:w-24">
        <p className="font-display text-sm font-bold whitespace-nowrap text-white sm:text-lg">{timeLabel(match.scheduled_at)}</p>
        <p className="font-mono text-[10px] text-slate-500">{match.match_code}</p>
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4">
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">
          <span className="hidden truncate text-sm font-semibold text-white sm:block">{match.team_a.name}</span>
          <span className="truncate text-sm font-semibold text-white sm:hidden">{match.team_a.short_name}</span>
          <TeamAvatar team={match.team_a} size="size-9 sm:size-11" glow />
        </div>
        <span className="shrink-0 font-display text-xs font-black text-slate-500 italic">VS</span>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <TeamAvatar team={match.team_b} size="size-9 sm:size-11" glow />
          <span className="hidden truncate text-sm font-semibold text-white sm:block">{match.team_b.name}</span>
          <span className="truncate text-sm font-semibold text-white sm:hidden">{match.team_b.short_name}</span>
        </div>
      </div>

      <div className="hidden w-40 shrink-0 flex-col items-end gap-1 md:flex">
        <StatusTag status={match.match_status} size="sm" />
        <span className="text-[11px] text-slate-400">{STAGE_LABELS[match.stage]}</span>
      </div>

      <span
        className={`grid size-10 shrink-0 place-items-center rounded-full text-white transition duration-300 group-hover:scale-110 ${
          live ? 'bg-live-gradient shadow-[0_4px_18px_-2px_rgb(255_31_75/0.7)]' : playable ? 'bg-aurora' : 'bg-white/10'
        }`}
      >
        {playable ? <Play className="ml-0.5 size-4 fill-current" /> : <ChevronRight className="size-4" />}
      </span>
    </Link>
  );
}
