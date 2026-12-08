import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Play, Info, MapPin, CalendarClock, Trophy } from 'lucide-react';
import PosterArt from './PosterArt';
import StatusTag from './StatusTag';
import Countdown from './Countdown';
import TeamAvatar from '../TeamAvatar';
import { STAGE_LABELS } from '../../utils/format';
import { dayLabel, timeLabel } from '../../utils/media';

const SLIDE_MS = 7000;

const KICKER = {
  LIVE: 'Streaming now',
  UPCOMING: 'Coming up',
  REPLAY_AVAILABLE: 'Watch the full replay',
  REPLAY_PROCESSING: 'Replay on the way',
  ENDED: 'Match ended',
};

/** Full-width featured carousel: auto-advances, pauses on hover/focus, swipe + keyboard support. */
export default function HeroCarousel({ slides, tournament }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touch = useRef(null);
  const count = slides.length;
  const current = slides[Math.min(index, count - 1)];

  const go = useCallback((i) => setIndex(((i % count) + count) % count), [count]);

  useEffect(() => {
    if (count < 2 || paused) return undefined;
    const t = setTimeout(() => go(index + 1), SLIDE_MS);
    return () => clearTimeout(t);
  }, [index, paused, count, go]);

  if (!current) return null;
  const m = current;
  const live = m.match_status === 'LIVE';

  return (
    <section
      className="relative isolate flex min-h-[86svh] w-full flex-col overflow-hidden sm:h-[78svh] sm:min-h-[520px] sm:max-h-[760px]"
      aria-roledescription="carousel"
      aria-label="Featured matches"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(index + 1);
        if (e.key === 'ArrowLeft') go(index - 1);
      }}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current == null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      {/* background art, re-mounted per slide so the Ken Burns zoom replays */}
      <div key={`bg-${m.id}`} className="absolute inset-0 -z-10 animate-fade-in">
        <div className="size-full animate-ken-burns">
          {/* phones: art sits in the top half, behind the header, away from the text */}
          <PosterArt match={m} big eager imgClassName="-translate-y-[18%] sm:translate-y-0 md:translate-x-[30%] lg:translate-x-[26%]" />
        </div>
      </div>
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink-950 via-ink-950/80 to-ink-950/10" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950 via-ink-950/70 to-ink-950/50 sm:via-transparent sm:to-ink-950/60" />
      <div className="absolute -bottom-40 -left-40 -z-10 size-[36rem] rounded-full bg-glow-violet/25 blur-3xl" />

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-end px-4 pt-24 pb-24 sm:px-6 sm:pb-32">
        <div key={`txt-${m.id}`} className="max-w-2xl">
          <p className="flex animate-fade-up flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-bold tracking-[0.14em] text-slate-300 uppercase sm:text-xs sm:tracking-[0.25em]">
            <Trophy className="size-4 shrink-0 text-amber-300" />
            <span className="text-gold">{tournament?.name}</span>
            <span className="whitespace-nowrap">
              <span className="mr-2 text-slate-500">·</span>
              {STAGE_LABELS[m.stage]}
            </span>
          </p>

          <div className="mt-4 flex animate-fade-up flex-wrap items-center gap-3 [animation-delay:80ms]">
            <StatusTag status={m.match_status} size="lg" />
            <span className="text-sm font-semibold text-slate-300">{KICKER[m.match_status]}</span>
          </div>

          <h1 className="mt-4 animate-fade-up font-display text-[1.85rem] leading-[1.08] font-black tracking-tight text-balance text-white [animation-delay:160ms] sm:text-5xl lg:text-6xl">
            {m.team_a.name}
            <span className="mx-2 text-aurora italic sm:mx-3">vs</span>
            <br className="hidden sm:block" />
            {m.team_b.name}
          </h1>

          <div className="mt-4 flex animate-fade-up flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-slate-300 [animation-delay:240ms] sm:mt-5 sm:gap-x-5 sm:text-sm">
            <span className="hidden items-center -space-x-2 sm:flex">
              <TeamAvatar team={m.team_a} size="size-8" glow />
              <TeamAvatar team={m.team_b} size="size-8" glow />
            </span>
            <span className="flex items-center gap-1.5">
              <CalendarClock className="size-4 text-slate-400" /> {dayLabel(m.scheduled_at)}, {timeLabel(m.scheduled_at)} IST
            </span>
            {m.venue && (
              <span className="flex items-center gap-1.5">
                <MapPin className="size-4 text-slate-400" /> {m.venue}
              </span>
            )}
            <span className="font-mono text-xs text-slate-400">{m.match_code}</span>
          </div>

          {m.scorecard?.result_text && (
            <p className="mt-4 inline-block animate-fade-up rounded-lg bg-emerald-400/15 px-3 py-1.5 text-sm font-semibold text-emerald-200 ring-1 ring-emerald-300/30 [animation-delay:280ms]">
              {m.scorecard.result_text}
            </p>
          )}

          <div className="mt-6 flex animate-fade-up flex-wrap items-center gap-3 [animation-delay:320ms] sm:mt-7">
            {live ? (
              <Link to={`/match/${m.match_code}`} className="btn-glow-live sheen flex-1 px-6 text-base sm:flex-none sm:px-7">
                <Play className="size-5 fill-current" /> Watch live
              </Link>
            ) : m.match_status === 'REPLAY_AVAILABLE' ? (
              <Link to={`/match/${m.match_code}`} className="btn-glow sheen flex-1 px-6 text-base sm:flex-none sm:px-7">
                <Play className="size-5 fill-current" /> Watch replay
              </Link>
            ) : m.match_status === 'UPCOMING' ? (
              <Countdown to={m.scheduled_at} compact />
            ) : null}
            <Link to={`/match/${m.match_code}`} className="btn-ghost-light flex-1 sm:flex-none">
              <Info className="size-4" /> Match details
            </Link>
          </div>
        </div>
      </div>

      {/* controls */}
      {count > 1 && (
        <div className="absolute inset-x-0 bottom-6 mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:bottom-8 sm:px-6">
          <div className="flex items-center gap-2" role="tablist" aria-label="Choose slide">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`${s.team_a.short_name} vs ${s.team_b.short_name}`}
                onClick={() => go(i)}
                className={`relative h-1.5 overflow-hidden rounded-full bg-white/20 transition-all duration-500 ${i === index ? 'w-12' : 'w-4 hover:bg-white/40'}`}
              >
                {i === index && (
                  <span
                    key={`${index}-${paused}`}
                    className={`absolute inset-0 origin-left bg-aurora ${paused ? '' : 'animate-progress'}`}
                    style={{ animationDuration: `${SLIDE_MS}ms` }}
                  />
                )}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => go(index - 1)} className="grid size-10 place-items-center rounded-full glass text-white transition hover:bg-white/20" aria-label="Previous slide">
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" onClick={() => go(index + 1)} className="grid size-10 place-items-center rounded-full glass text-white transition hover:bg-white/20" aria-label="Next slide">
              <ChevronRight className="size-5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
