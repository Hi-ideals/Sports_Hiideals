import { Link } from 'react-router-dom';
import { Play, CalendarClock, MapPin } from 'lucide-react';
import PosterArt from './PosterArt';
import StatusTag from './StatusTag';
import { STAGE_LABELS } from '../../utils/format';
import { dayLabel, timeLabel } from '../../utils/media';

const ctaOf = (status) =>
  status === 'LIVE' ? 'Watch live' : status === 'REPLAY_AVAILABLE' ? 'Watch replay' : status === 'UPCOMING' ? 'Match preview' : 'Match details';

/**
 * Poster-style video card: lifts and glows on hover, a play button fades in,
 * live matches get an animated gradient border.
 */
export default function MatchCard({ match, index = 0, className = 'w-[78vw] max-w-[320px] sm:w-[300px]' }) {
  const live = match.match_status === 'LIVE';
  const playable = Boolean(match.player);

  return (
    <Link
      to={`/match/${match.match_code}`}
      className={`group relative block shrink-0 snap-start animate-fade-up focus-visible:outline-none ${className}`}
      style={{ animationDelay: `${Math.min(index, 8) * 70}ms` }}
      aria-label={`${match.team_a.name} vs ${match.team_b.name}, ${ctaOf(match.match_status)}`}
    >
      <div
        className={`rounded-2xl p-[2px] transition duration-500 group-hover:-translate-y-1.5 group-focus-visible:-translate-y-1.5 ${
          live
            ? 'animate-gradient bg-live-gradient bg-[length:200%_200%] shadow-[0_10px_40px_-10px_rgb(255_31_75/0.8)]'
            : 'bg-white/10 group-hover:bg-aurora group-hover:shadow-[0_18px_50px_-12px_rgb(139_61_255/0.7)] group-focus-visible:bg-aurora'
        }`}
      >
        <div className="relative aspect-video overflow-hidden rounded-[14px] bg-ink-800">
          <PosterArt match={match} imgClassName="transition duration-700 ease-out group-hover:scale-110" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-950/95 via-transparent to-transparent" />

          <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
            <StatusTag status={match.match_status} size="sm" />
            <span className="rounded-md bg-black/45 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white/85 backdrop-blur">
              {match.match_code}
            </span>
          </div>

          {/* play button */}
          <span
            className={`absolute top-1/2 left-1/2 grid size-14 -translate-1/2 place-items-center rounded-full text-white shadow-xl transition duration-500 ${
              playable ? 'scale-75 opacity-0 group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100' : 'hidden'
            } ${live ? 'bg-live-gradient' : 'bg-aurora'}`}
          >
            <Play className="ml-0.5 size-6 fill-current" />
          </span>

          <div className="absolute inset-x-3 bottom-3">
            <p className="font-display text-lg leading-tight font-bold text-white drop-shadow">
              {match.team_a.short_name} <span className="text-white/50">vs</span> {match.team_b.short_name}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-white/70">
              <CalendarClock className="size-3" />
              {dayLabel(match.scheduled_at)} · {timeLabel(match.scheduled_at)}
            </p>
          </div>
        </div>
      </div>

      <div className="px-1 pt-3">
        <p className="truncate text-sm font-semibold text-white">
          {match.team_a.name} <span className="text-slate-500">vs</span> {match.team_b.name}
        </p>
        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-400">
          {STAGE_LABELS[match.stage]}
          {match.venue && (
            <>
              <span className="text-slate-600">•</span>
              <MapPin className="size-3 shrink-0" />
              <span className="truncate">{match.venue}</span>
            </>
          )}
        </p>
        {match.scorecard?.result_text && <p className="mt-1 truncate text-xs font-semibold text-emerald-300">{match.scorecard.result_text}</p>}
        <p
          className={`mt-1.5 text-xs font-bold tracking-wide uppercase transition group-hover:translate-x-1 ${
            live ? 'text-rose-300' : 'text-aurora'
          }`}
        >
          {ctaOf(match.match_status)} →
        </p>
      </div>
    </Link>
  );
}
