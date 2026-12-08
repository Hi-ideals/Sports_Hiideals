import { Link } from 'react-router-dom';
import {
  CalendarDays, Trophy, Radio, Clock, Flag, Hourglass, PlayCircle, HelpCircle, XCircle, Film, MonitorPlay, Activity, ArrowRight, Sparkles,
} from 'lucide-react';
import { PageLoader } from '../../../components/ui/Spinner';
import EmptyState from '../../../components/ui/EmptyState';
import { MatchStatusBadge, TournamentStatusBadge } from '../../../components/ui/StatusBadge';
import TeamAvatar from '../../../components/TeamAvatar';
import Countdown from '../../../components/public/Countdown';
import useAsync from '../../../hooks/useAsync';
import { useAuth } from '../../../context/AuthContext';
import JobsCard from './JobsCard';
import AlertBanner from '../monitoring/AlertBanner';
import { getMatchSummary, listMatches } from '../matches/match.service';
import { listTournaments } from '../tournaments/tournament.service';
import { MATCH_STATUS_LABELS, formatDateTime } from '../../../utils/format';

const TILES = [
  { s: 'UPCOMING', icon: Clock, grad: 'from-sky-400 to-blue-600', glow: 'bg-sky-400' },
  { s: 'LIVE', icon: Radio, grad: 'from-rose-500 to-orange-500', glow: 'bg-rose-500' },
  { s: 'ENDED', icon: Flag, grad: 'from-slate-400 to-slate-600', glow: 'bg-slate-400' },
  { s: 'REPLAY_PROCESSING', icon: Hourglass, grad: 'from-amber-400 to-orange-500', glow: 'bg-amber-400' },
  { s: 'REPLAY_AVAILABLE', icon: PlayCircle, grad: 'from-emerald-400 to-teal-600', glow: 'bg-emerald-400' },
  { s: 'UNMATCHED', icon: HelpCircle, grad: 'from-violet-500 to-fuchsia-600', glow: 'bg-violet-500' },
  { s: 'FAILED', icon: XCircle, grad: 'from-rose-500 to-red-700', glow: 'bg-rose-500' },
];

const QUICK = [
  { to: '/admin/matches', label: 'Fixtures', icon: CalendarDays },
  { to: '/admin/replays', label: 'Replays', icon: Film },
  { to: '/admin/youtube', label: 'YouTube', icon: MonitorPlay },
  { to: '/admin/monitoring', label: 'Monitoring', icon: Activity },
];

const greeting = () => {
  const h = Number(new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, loading, error } = useAsync(async () => {
    const [summary, tournaments, upcoming] = await Promise.all([
      getMatchSummary(),
      listTournaments(),
      listMatches({ status: 'UPCOMING,LIVE', from: new Date(Date.now() - 6 * 3600000).toISOString(), limit: 8 }),
    ]);
    return { summary, tournaments, upcoming: upcoming.data };
  });

  if (loading) return <PageLoader />;
  if (error) return <p className="text-sm text-red-600">{error}</p>;

  const { summary, tournaments, upcoming } = data;
  const total = TILES.reduce((n, t) => n + (summary[t.s] || 0), 0);
  const liveCount = summary.LIVE || 0;
  const next = upcoming.find((m) => m.match_status === 'UPCOMING');

  return (
    <>
      {/* welcome banner */}
      <section className="relative mb-6 animate-fade-up overflow-hidden rounded-3xl bg-ink-900 p-6 text-white shadow-[0_24px_60px_-24px_rgb(30_27_75/0.7)] sm:p-8">
        <div className="absolute inset-0 animate-gradient bg-aurora bg-[length:200%_200%] opacity-35" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_15%,rgb(255_255_255/0.22),transparent_45%)]" />
        <div className="absolute -bottom-24 -left-16 size-72 rounded-full bg-glow-blue/40 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-white/80">
              <Sparkles className="size-4 text-amber-300" /> {greeting()}, {user?.name?.split(' ')[0] || 'Admin'}
            </p>
            <h1 className="mt-2 font-display text-3xl font-black tracking-tight sm:text-4xl">Tournament control centre</h1>
            <p className="mt-2 max-w-xl text-sm text-white/75">
              {liveCount > 0
                ? `${liveCount} match${liveCount > 1 ? 'es are' : ' is'} live right now.`
                : next
                  ? `Next up: ${next.team_a.name} vs ${next.team_b.name} · ${formatDateTime(next.scheduled_at)}`
                  : 'No fixtures coming up. Create fixtures from a tournament page.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {QUICK.map(({ to, label, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold ring-1 ring-white/20 backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/20"
                >
                  <Icon className="size-4" /> {label}
                </Link>
              ))}
            </div>
          </div>
          {liveCount > 0 ? (
            <Link
              to="/admin/matches?status=LIVE"
              className="sheen relative flex items-center gap-3 overflow-hidden rounded-2xl bg-live-gradient px-5 py-4 font-bold shadow-[0_10px_30px_-8px_rgb(255_31_75/0.8)] transition hover:-translate-y-0.5"
            >
              <span className="relative flex size-3">
                <span className="absolute inset-0 animate-live-ping rounded-full bg-white" />
                <span className="relative size-3 rounded-full bg-white" />
              </span>
              {liveCount} LIVE now <ArrowRight className="size-4" />
            </Link>
          ) : (
            next && (
              <Link to={`/admin/matches/${next.id}`} className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/20 backdrop-blur transition hover:bg-white/15">
                <p className="text-[10px] font-bold tracking-[0.2em] text-white/70 uppercase">Next fixture · {next.match_code}</p>
                <div className="mt-2 flex items-center gap-2">
                  <TeamAvatar team={next.team_a} size="size-9" glow />
                  <span className="font-display text-sm font-black text-white/70 italic">VS</span>
                  <TeamAvatar team={next.team_b} size="size-9" glow />
                </div>
                <div className="mt-3">
                  <Countdown to={next.scheduled_at} compact />
                </div>
              </Link>
            )
          )}
        </div>
      </section>

      <AlertBanner />

      {/* status tiles */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {TILES.map(({ s, icon: Icon, grad, glow }, i) => {
          const n = summary[s] || 0;
          return (
            <Link
              key={s}
              to={`/admin/matches?status=${s}`}
              className="card group relative animate-fade-up overflow-hidden p-4 transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-18px_rgb(30_27_75/0.4)]"
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <div className={`absolute -top-8 -right-8 size-24 rounded-full opacity-20 blur-2xl transition group-hover:opacity-40 ${glow}`} />
              <span className={`relative grid size-9 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md ${grad}`}>
                <Icon className="size-4" />
                {s === 'LIVE' && n > 0 && <span className="absolute -top-0.5 -right-0.5 size-2.5 animate-pulse rounded-full bg-white ring-2 ring-rose-500" />}
              </span>
              <p className="relative mt-3 font-display text-3xl font-extrabold text-slate-900">{n}</p>
              <p className="relative text-xs font-semibold text-slate-500">{MATCH_STATUS_LABELS[s]}</p>
            </Link>
          );
        })}
      </section>

      {/* distribution bar */}
      {total > 0 && (
        <div className="card mt-3 p-4">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
            {TILES.filter((t) => summary[t.s]).map((t) => (
              <div
                key={t.s}
                className={`h-full bg-gradient-to-r ${t.grad} transition-all duration-700`}
                style={{ width: `${(summary[t.s] / total) * 100}%` }}
                title={`${MATCH_STATUS_LABELS[t.s]}: ${summary[t.s]}`}
              />
            ))}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            {TILES.filter((t) => summary[t.s]).map((t) => (
              <span key={t.s} className="flex items-center gap-1.5">
                <span className={`size-2 rounded-full bg-gradient-to-r ${t.grad}`} />
                {MATCH_STATUS_LABELS[t.s]} · <b className="text-slate-700">{Math.round((summary[t.s] / total) * 100)}%</b>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <section className="card overflow-hidden xl:col-span-3">
          <div className="card-head">
            <h2 className="card-title">
              <Radio className="size-4" /> Live & next fixtures
            </h2>
            <Link to="/admin/matches" className="link-accent flex items-center gap-1">
              View all <ArrowRight className="size-4" />
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No upcoming fixtures" description="Create fixtures from a tournament page." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcoming.map((m) => (
                <li key={m.id}>
                  <Link to={`/admin/matches/${m.id}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-violet-50/40">
                    <div className="flex shrink-0 -space-x-2">
                      <TeamAvatar team={m.team_a} size="size-9" className="ring-2 ring-white" />
                      <TeamAvatar team={m.team_b} size="size-9" className="ring-2 ring-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {m.team_a.name} <span className="font-normal text-slate-400">vs</span> {m.team_b.name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-2 text-xs whitespace-nowrap text-slate-500">
                        <span className="rounded bg-violet-50 px-1.5 py-0.5 font-mono font-semibold text-violet-700">{m.match_code}</span>
                        {formatDateTime(m.scheduled_at)}
                      </p>
                    </div>
                    <MatchStatusBadge status={m.match_status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden xl:col-span-2">
          <div className="card-head">
            <h2 className="card-title">
              <Trophy className="size-4" /> Tournaments
            </h2>
            <Link to="/admin/tournaments" className="link-accent flex items-center gap-1">
              Manage <ArrowRight className="size-4" />
            </Link>
          </div>
          {tournaments.length === 0 ? (
            <EmptyState icon={Trophy} title="No tournaments yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {tournaments.slice(0, 6).map((t) => (
                <li key={t.id}>
                  <Link to={`/admin/tournaments/${t.id}`} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-violet-50/40">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-aurora font-display text-sm font-black text-white shadow-[0_6px_16px_-6px_rgb(139_61_255/0.7)]">
                      {t.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">{t.name}</p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono">{t.code_prefix}</span> · {t.team_count} teams · {t.match_count} fixtures
                      </p>
                    </div>
                    <TournamentStatusBadge status={t.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <JobsCard />
    </>
  );
}
