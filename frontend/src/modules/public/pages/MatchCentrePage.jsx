import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Radio, CalendarDays, Film, Trophy, Users, Swords, Tv } from 'lucide-react';
import usePolling from '../../../hooks/usePolling';
import HeroCarousel from '../../../components/public/HeroCarousel';
import MatchCard from '../../../components/public/MatchCard';
import Rail from '../../../components/public/Rail';
import Ticker from '../../../components/public/Ticker';
import StatsBand from '../../../components/public/StatsBand';
import ScheduleRow from '../../../components/public/ScheduleRow';
import Countdown from '../../../components/public/Countdown';
import LiveBadge from '../../../components/public/LiveBadge';
import TeamAvatar from '../../../components/TeamAvatar';
import { listPublicTournaments, listTournamentMatches } from '../public.service';
import { formatDate } from '../../../utils/format';
import { COMPLETED, dayLabel, groupMatches, teamsOf } from '../../../utils/media';

/** Pick the tournament to show by default: ongoing first, then upcoming, then latest. */
const defaultTournament = (list) =>
  list.find((t) => t.status === 'ongoing') || list.find((t) => t.status === 'upcoming') || list[0];

const dayKey = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

const FILTERS = [
  { key: 'all', label: 'All matches' },
  { key: 'live', label: 'Live' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
];

/** Hero slides: everything live, then the next fixtures, then the newest replays. */
const heroSlides = ({ live, upcoming, replays, completed }) => {
  const slides = [...live, ...upcoming.slice(0, 3), ...replays.slice(0, 2)];
  if (!slides.length) slides.push(...completed.slice(0, 3));
  return slides.slice(0, 6);
};

function EmptyRail({ icon: Icon, children }) {
  return (
    <div className="flex w-full items-center gap-4 rounded-2xl glass p-6 text-slate-300">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-aurora">
        <Icon className="size-5 text-white" />
      </span>
      <div className="text-sm">{children}</div>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="min-h-[86svh] bg-gradient-to-br from-ink-800 to-ink-950 sm:h-[78svh] sm:min-h-[520px] sm:max-h-[760px]" />
      <div className="mx-auto flex max-w-7xl gap-5 overflow-hidden px-4 py-10 sm:px-6">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="aspect-video w-[300px] shrink-0 rounded-2xl bg-white/5" />
        ))}
      </div>
    </div>
  );
}

export default function MatchCentrePage() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('all');
  const [day, setDay] = useState(null);

  useEffect(() => {
    document.title = 'Sports Bidar | Cricket Live & Replays';
  }, []);

  // Tournaments rarely change; refresh every 5 minutes.
  const { data: tournaments, error: tError } = usePolling(listPublicTournaments, 300000, []);
  const tournament = useMemo(() => {
    if (!tournaments?.length) return null;
    return tournaments.find((t) => t.slug === params.get('t')) || defaultTournament(tournaments);
  }, [tournaments, params]);

  // Matches refresh every 30s so live/replay changes appear without reloading.
  const { data: matches } = usePolling(
    () => (tournament ? listTournamentMatches(tournament.id) : Promise.resolve([])),
    30000,
    [tournament?.id],
  );

  const groups = useMemo(() => groupMatches(matches || []), [matches]);
  const teams = useMemo(() => teamsOf(matches || []), [matches]);
  const slides = useMemo(() => heroSlides(groups), [groups]);

  // Schedule: filter, then group by day.
  const filtered = useMemo(() => {
    const all = [...(matches || [])].sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at));
    if (filter === 'live') return all.filter((m) => m.match_status === 'LIVE');
    if (filter === 'upcoming') return all.filter((m) => m.match_status === 'UPCOMING');
    if (filter === 'completed') return all.filter((m) => COMPLETED.includes(m.match_status)).reverse();
    return all;
  }, [matches, filter]);

  const days = useMemo(() => {
    const map = new Map();
    for (const m of filtered) {
      const k = dayKey(m.scheduled_at);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(m);
    }
    return [...map.entries()];
  }, [filtered]);

  // Default day: today if it has matches, else the next day with fixtures, else the first.
  const todayKey = dayKey(new Date().toISOString());
  const activeDay =
    days.find(([k]) => k === day)?.[0] ??
    (days.find(([k]) => k === todayKey) || days.find(([k]) => k > todayKey) || days[0])?.[0];
  const dayMatches = days.find(([k]) => k === activeDay)?.[1] ?? [];

  if (tError) {
    return (
      <div className="grid min-h-[70vh] place-items-center px-4 pt-16 text-center text-slate-400">
        <div>
          <Tv className="mx-auto size-12 text-slate-600" />
          <p className="mt-4">The match centre is not available right now. Please try again in a moment.</p>
        </div>
      </div>
    );
  }
  if (!tournaments || (tournament && !matches)) return <HomeSkeleton />;
  if (!tournament) {
    return (
      <div className="grid min-h-[80vh] place-items-center px-4 pt-16 text-center">
        <div className="animate-fade-up">
          <span className="mx-auto grid size-20 animate-float place-items-center rounded-3xl bg-aurora shadow-[0_20px_60px_-10px_rgb(139_61_255/0.7)]">
            <Trophy className="size-9 text-white" />
          </span>
          <h1 className="mt-6 font-display text-4xl font-black text-white">The season is warming up</h1>
          <p className="mt-2 text-slate-400">No tournaments have been announced yet. Check back soon!</p>
        </div>
      </div>
    );
  }

  const next = groups.upcoming[0];

  return (
    <>
      {slides.length ? (
        <HeroCarousel slides={slides} tournament={tournament} />
      ) : (
        <section className="relative grid min-h-[60vh] place-items-center overflow-hidden px-4 pt-24 text-center">
          <div className="absolute inset-0 -z-10 animate-gradient bg-aurora bg-[length:200%_200%] opacity-30" />
          <div>
            <h1 className="font-display text-5xl font-black text-white">{tournament.name}</h1>
            <p className="mt-3 text-slate-300">Fixtures will be announced soon.</p>
          </div>
        </section>
      )}

      {/* tournament switcher + quick stats */}
      <section className="relative z-10 mx-auto -mt-4 max-w-7xl px-4 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="animate-fade-up">
            <p className="text-xs font-bold tracking-[0.25em] text-slate-400 uppercase">Tournament</p>
            <h2 className="font-display text-2xl font-black text-white sm:text-3xl">
              <span className="text-aurora">{tournament.name}</span>
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {tournament.venue && `${tournament.venue} · `}
              {formatDate(tournament.start_date)} – {formatDate(tournament.end_date)}
            </p>
          </div>
          {tournaments.length > 1 && (
            <div className="no-scrollbar flex max-w-full gap-2 overflow-x-auto" role="tablist" aria-label="Tournaments">
              {tournaments.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={t.id === tournament.id}
                  onClick={() => {
                    setDay(null);
                    setParams({ t: t.slug });
                  }}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${
                    t.id === tournament.id ? 'bg-aurora text-white shadow-[0_6px_24px_-6px_rgb(139_61_255/0.8)]' : 'glass text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          )}
        </div>
        <StatsBand
          items={[
            { label: 'Matches', value: matches.length, icon: Swords, tone: 'bg-glow-blue' },
            { label: 'Teams', value: teams.length, icon: Users, tone: 'bg-glow-violet' },
            { label: 'Live now', value: groups.live.length, icon: Radio, tone: 'bg-live' },
            { label: 'Replays', value: groups.replays.length, icon: Film, tone: 'bg-emerald-400' },
          ]}
        />
      </section>

      <div className="mt-8">
        <Ticker live={groups.live} upcoming={groups.upcoming} />
      </div>

      <Rail
        id="live"
        title="Live now"
        badge={groups.live.length > 0 && <LiveBadge size="sm" />}
        subtitle={groups.live.length ? 'Jump straight into the action' : undefined}
      >
        {groups.live.length ? (
          groups.live.map((m, i) => <MatchCard key={m.id} match={m} index={i} />)
        ) : (
          <EmptyRail icon={Radio}>
            <p className="font-semibold text-white">No match is live right now.</p>
            {next ? (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <span>
                  Next up: <b className="text-white">{next.team_a.short_name} vs {next.team_b.short_name}</b> · {dayLabel(next.scheduled_at)}
                </span>
                <Countdown to={next.scheduled_at} compact />
              </div>
            ) : (
              <p className="mt-1 text-slate-400">Catch up on the replays below.</p>
            )}
          </EmptyRail>
        )}
      </Rail>

      {groups.upcoming.length > 0 && (
        <Rail id="upcoming" title="Coming up" subtitle="Don't miss a ball – these start soon">
          {groups.upcoming.slice(0, 12).map((m, i) => (
            <MatchCard key={m.id} match={m} index={i} />
          ))}
        </Rail>
      )}

      <Rail id="replays" title="Watch the replays" subtitle={groups.replays.length ? 'Every ball, whenever you want it' : undefined}>
        {groups.replays.length ? (
          groups.replays.map((m, i) => <MatchCard key={m.id} match={m} index={i} />)
        ) : (
          <EmptyRail icon={Film}>
            <p className="font-semibold text-white">Replays appear here automatically</p>
            <p className="mt-1 text-slate-400">Full match replays are published as soon as YouTube finishes processing them.</p>
          </EmptyRail>
        )}
      </Rail>

      {/* full schedule */}
      <section id="schedule" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="section-title">Schedule & results</h2>
            <p className="mt-1 pl-4.5 text-sm text-slate-400">All fixtures in IST</p>
          </div>
          <div className="no-scrollbar flex w-full gap-1 overflow-x-auto rounded-full glass p-1 sm:w-auto" role="tablist" aria-label="Filter matches">
            {FILTERS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                onClick={() => {
                  setFilter(key);
                  setDay(null);
                }}
                className={`flex-1 shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition sm:flex-none sm:px-4 sm:text-sm ${
                  filter === key ? 'bg-aurora text-white shadow-[0_4px_18px_-4px_rgb(139_61_255/0.8)]' : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
                {key === 'live' && groups.live.length > 0 && <span className="ml-1.5 inline-block size-1.5 animate-pulse rounded-full bg-live align-middle" />}
              </button>
            ))}
          </div>
        </div>

        {days.length > 0 && (
          <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Match days">
            {days.map(([k, list]) => {
              const d = new Date(list[0].scheduled_at);
              const active = k === activeDay;
              return (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDay(k)}
                  className={`flex min-w-16 shrink-0 flex-col items-center rounded-2xl px-3 py-2 transition duration-300 ${
                    active ? 'bg-aurora text-white shadow-[0_8px_24px_-8px_rgb(139_61_255/0.9)]' : 'glass text-slate-300 hover:-translate-y-0.5 hover:bg-white/10'
                  }`}
                >
                  <span className="text-[10px] font-bold tracking-widest uppercase opacity-80">
                    {d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' })}
                  </span>
                  <span className="font-display text-xl font-extrabold">{d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit' })}</span>
                  <span className="text-[10px] font-semibold uppercase opacity-80">
                    {d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' })}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-5 space-y-3">
          {dayMatches.length ? (
            <>
              <p className="text-sm font-semibold text-slate-300">
                {dayLabel(dayMatches[0].scheduled_at)} · {dayMatches.length} match{dayMatches.length > 1 ? 'es' : ''}
              </p>
              {dayMatches.map((m, i) => (
                <ScheduleRow key={`${activeDay}-${m.id}`} match={m} index={i} />
              ))}
            </>
          ) : (
            <EmptyRail icon={CalendarDays}>
              <p className="font-semibold text-white">Nothing here yet</p>
              <p className="mt-1 text-slate-400">No matches match this filter.</p>
            </EmptyRail>
          )}
        </div>
      </section>

      {/* teams */}
      {teams.length > 0 && (
        <section id="teams" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-8 sm:px-6">
          <h2 className="section-title">The teams</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {teams.map((t, i) => (
              <div
                key={t.id}
                className="group relative flex animate-fade-up flex-col items-center gap-3 overflow-hidden rounded-2xl glass p-4 text-center transition duration-300 hover:-translate-y-1 hover:bg-white/10 sm:flex-row sm:gap-4 sm:text-left"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <TeamAvatar team={t} size="size-14" glow className="shrink-0 transition duration-500 group-hover:scale-110 group-hover:rotate-[-6deg]" />
                <div className="w-full min-w-0">
                  <p className="font-display text-sm leading-snug font-bold text-balance text-white sm:truncate sm:text-base">{t.name}</p>
                  <p className="text-xs font-semibold tracking-widest text-slate-400 uppercase">{t.short_name}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* closing banner */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl p-6 sm:p-12">
          <div className="absolute inset-0 animate-gradient bg-aurora bg-[length:200%_200%]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgb(255_255_255/0.3),transparent_50%)]" />
          <div className="relative flex flex-wrap items-center justify-between gap-6">
            <div>
              <p className="font-display text-2xl font-black text-white sm:text-4xl">Never miss a moment.</p>
              <p className="mt-2 max-w-lg text-white/85">
                Live matches switch to the full replay on the same page – just come back and press play.
              </p>
            </div>
            <a href="#schedule" className="w-full rounded-full bg-white px-6 py-3 text-center text-sm font-bold text-ink-900 shadow-xl sm:w-auto transition hover:-translate-y-0.5 hover:shadow-2xl">
              See the schedule
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
