import { Link } from 'react-router-dom';
import { LiveBars } from './LiveBadge';
import { dayLabel, timeLabel } from '../../utils/media';

/** Scrolling strip of live and next matches. Pauses on hover. */
export default function Ticker({ live = [], upcoming = [] }) {
  const items = [
    ...live.map((m) => ({ m, live: true })),
    ...upcoming.slice(0, 8).map((m) => ({ m, live: false })),
  ];
  if (!items.length) return null;
  // Repeat so the strip is always wider than the screen, then duplicate once for the seamless loop.
  const base = Array.from({ length: Math.ceil(10 / items.length) }, () => items).flat();
  const loop = [...base, ...base];

  return (
    <div className="relative border-y border-white/10 bg-ink-900/70 backdrop-blur">
      <div className="group mask-fade-x flex overflow-hidden py-3">
        <div className="flex w-max shrink-0 animate-marquee items-center gap-10 pr-10 group-hover:[animation-play-state:paused]">
          {loop.map(({ m, live: isLive }, i) => (
            <Link
              key={`${m.id}-${i}`}
              to={`/match/${m.match_code}`}
              className="flex items-center gap-2.5 text-sm whitespace-nowrap text-slate-300 transition hover:text-white"
              tabIndex={i < items.length ? 0 : -1}
            >
              {isLive ? (
                <span className="flex items-center gap-1.5 text-xs font-black tracking-widest text-rose-400 uppercase">
                  <LiveBars /> Live
                </span>
              ) : (
                <span className="text-xs font-bold tracking-wider text-sky-300 uppercase">
                  {dayLabel(m.scheduled_at)} {timeLabel(m.scheduled_at)}
                </span>
              )}
              <span className="font-semibold">
                {m.team_a.name} <span className="text-slate-500">vs</span> {m.team_b.name}
              </span>
              <span className="text-aurora">✦</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
