import { useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, CalendarClock, MapPin, FileText, Hourglass, Flag, Film, Radio, Share2, Trophy, Hash, Play } from 'lucide-react';
import usePolling from '../../../hooks/usePolling';
import TeamAvatar from '../../../components/TeamAvatar';
import YouTubePlayer from '../../../components/public/YouTubePlayer';
import Countdown from '../../../components/public/Countdown';
import StatusTag from '../../../components/public/StatusTag';
import PosterArt from '../../../components/public/PosterArt';
import MatchCard from '../../../components/public/MatchCard';
import Rail from '../../../components/public/Rail';
import { LiveBars } from '../../../components/public/LiveBadge';
import { getMatchByCode, listPublishedVideos, listTournamentMatches } from '../public.service';
import { STAGE_LABELS, formatDateTime } from '../../../utils/format';
import { VIDEO_TYPE_LABELS, formatDuration } from '../../../utils/youtube';
import { groupMatches, teamGradient } from '../../../utils/media';

/**
 * Refresh fast while something is about to change (live, ended, processing, starting soon),
 * slowly otherwise. This is what swaps live -> replay on the same page (FR-13).
 */
const refreshInterval = (data) => {
  const m = data?.match;
  if (!m) return 30000;
  if (['LIVE', 'ENDED', 'REPLAY_PROCESSING'].includes(m.match_status)) return 20000;
  if (m.match_status === 'UPCOMING' && new Date(m.scheduled_at) - Date.now() < 3 * 3600000) return 20000;
  return 120000;
};

const KICKER = {
  LIVE: 'Streaming live now',
  UPCOMING: 'Live telecast starts soon',
  ENDED: 'Match ended',
  REPLAY_PROCESSING: 'Replay is being prepared',
  REPLAY_AVAILABLE: 'Full match replay',
};

/** The 16:9 stage when there is no video to play yet. */
function StatePanel({ match, icon: Icon, title, children }) {
  return (
    <div className="rounded-2xl bg-aurora p-[2px] shadow-[0_20px_80px_-20px_rgb(139_61_255/0.6)]">
      {/* phones: grows with its text (a fixed 16:9 box clipped it); 16:9 from sm up */}
      <div className="relative flex min-h-[15rem] w-full flex-col items-center justify-center gap-4 overflow-hidden rounded-[14px] px-5 py-8 text-center sm:aspect-video sm:min-h-0 sm:p-6">
        <div className="absolute inset-0 scale-110 opacity-60 blur-md">
          <PosterArt match={match} />
        </div>
        <div className="absolute inset-0 bg-ink-950/70" />
        <div className="relative flex flex-col items-center gap-3 sm:gap-4">
          <span className="grid size-12 animate-float place-items-center rounded-2xl glass sm:size-14">
            <Icon className="size-6 text-white sm:size-7" />
          </span>
          <h2 className="font-display text-lg leading-snug font-bold text-balance text-white sm:text-3xl">{title}</h2>
          {children}
        </div>
      </div>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 pt-24 sm:px-6">
      <div className="h-4 w-32 rounded bg-white/10" />
      <div className="mt-6 h-10 w-2/3 rounded-lg bg-white/10" />
      <div className="mt-6 aspect-video rounded-2xl bg-white/5" />
    </div>
  );
}

export default function MatchPage() {
  const { code } = useParams();
  const { data, error, loading } = usePolling(
    async () => {
      const match = await getMatchByCode(code);
      const videos = await listPublishedVideos(match.id);
      return { match, videos };
    },
    refreshInterval,
    [code],
  );

  const match = data?.match;

  // Other fixtures of the same tournament for the "up next" / replays rails.
  const { data: others } = usePolling(
    () => (match?.tournament_id ? listTournamentMatches(match.tournament_id) : Promise.resolve(null)),
    60000,
    [match?.tournament_id],
  );
  const more = useMemo(() => groupMatches((others || []).filter((m) => m.match_code !== code)), [others, code]);

  useEffect(() => {
    if (match) document.title = `${match.team_a.short_name} vs ${match.team_b.short_name} · ${match.match_code} | Bidar Sports`;
  }, [match]);

  if (loading && !data) return <PageSkeleton />;
  if (!match) {
    return (
      <div className="grid min-h-[70vh] place-items-center px-4 pt-16 text-center">
        <div>
          <p className="font-display text-3xl font-black text-white">{error?.response?.status === 404 ? 'Match not found' : 'This match could not be loaded'}</p>
          <Link to="/" className="btn-glow mt-6">
            <ArrowLeft className="size-4" /> Back to match centre
          </Link>
        </div>
      </div>
    );
  }

  const status = match.match_status;
  const live = status === 'LIVE';
  const title = `${match.team_a.name} vs ${match.team_b.name}`;
  const extras = (data.videos || []).filter((v) => v.video_type !== 'full_replay');

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, text: `${title} – ${KICKER[status]}`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied');
      }
    } catch {
      /* share sheet closed */
    }
  };

  let stage;
  if (match.player) {
    stage = <YouTubePlayer player={match.player} title={`${match.match_code} ${title}`} />;
  } else if (status === 'UPCOMING') {
    stage = (
      <StatePanel match={match} icon={CalendarClock} title="The live telecast will start here">
        <Countdown to={match.scheduled_at} />
        <p className="text-sm text-slate-300">{formatDateTime(match.scheduled_at)} IST · this page updates by itself</p>
      </StatePanel>
    );
  } else if (live) {
    stage = (
      <StatePanel match={match} icon={Radio} title="The match is live – the stream is starting…">
        <p className="flex items-center gap-2 text-sm text-rose-200">
          <LiveBars /> Hold tight, the player appears automatically.
        </p>
      </StatePanel>
    );
  } else if (status === 'REPLAY_AVAILABLE') {
    stage = <StatePanel match={match} icon={Film} title="The replay will appear here shortly" />;
  } else {
    stage = (
      <StatePanel match={match} icon={status === 'ENDED' ? Flag : Hourglass} title="Match ended – replay on the way">
        <p className="max-w-md text-sm text-slate-300">
          YouTube is preparing the full replay. It will start playing on this page automatically once it is ready.
        </p>
      </StatePanel>
    );
  }

  return (
    <div className="relative">
      {/* cinematic backdrop */}
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[75vh] overflow-hidden" aria-hidden>
        <div className="absolute inset-0 scale-125 opacity-35 blur-3xl">
          <PosterArt match={match} />
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-ink-950/40 via-ink-950/70 to-ink-950" />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 pt-20 sm:px-6 sm:pt-24">
        <Link to="/" className="group inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 transition hover:text-white">
          <ArrowLeft className="size-4 transition group-hover:-translate-x-1" /> Match centre
        </Link>

        <div className="mt-4 flex animate-fade-up flex-wrap items-center gap-x-3 gap-y-2 sm:mt-5">
          <StatusTag status={status} size="lg" />
          <span className="text-sm font-semibold text-slate-300">{KICKER[status]}</span>
        </div>
        <h1 className="mt-3 animate-fade-up font-display text-[1.65rem] leading-tight font-black tracking-tight text-balance text-white [animation-delay:80ms] sm:text-5xl">
          {match.team_a.name} <span className="text-aurora italic">vs</span> {match.team_b.name}
        </h1>
        <div className="mt-2 flex animate-fade-up flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-slate-400 [animation-delay:140ms]">
          <span className="flex w-full items-center gap-1.5 sm:w-auto">
            <Trophy className="size-4 shrink-0 text-amber-300" /> <span className="text-gold font-semibold">{match.tournament_name}</span>
          </span>
          <span className="hidden sm:inline">·</span>
          <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs ring-1 ring-white/10 sm:bg-transparent sm:p-0 sm:text-sm sm:ring-0">{STAGE_LABELS[match.stage]}</span>
          <span className="hidden sm:inline">·</span>
          <span className="rounded-full bg-white/5 px-2.5 py-0.5 font-mono text-xs ring-1 ring-white/10 sm:bg-transparent sm:p-0 sm:text-sm sm:ring-0">{match.match_code}</span>
        </div>

        <div className="mt-6 animate-fade-up [animation-delay:200ms]">{stage}</div>

        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          {/* scoreboard */}
          <section className="relative overflow-hidden rounded-3xl glass p-5 sm:p-8 lg:col-span-2">
            <div className="absolute -top-24 -left-24 size-64 rounded-full opacity-30 blur-3xl" style={{ backgroundImage: teamGradient(match.team_a) }} />
            <div className="absolute -right-24 -bottom-24 size-64 rounded-full opacity-30 blur-3xl" style={{ backgroundImage: teamGradient(match.team_b) }} />
            <div className="relative flex items-start justify-around gap-3 sm:items-center sm:gap-4">
              {[match.team_a, match.team_b].map((t, i) => (
                <div key={t.id} className={`flex min-w-0 flex-1 flex-col items-center gap-2.5 text-center sm:gap-3 ${i === 1 ? 'order-3' : ''}`}>
                  <TeamAvatar team={t} size="size-16 sm:size-24" glow className="animate-float" />
                  <div className="min-w-0">
                    <p className="font-display text-[15px] leading-snug font-bold text-balance text-white sm:text-xl">{t.name}</p>
                    <p className="text-xs font-semibold tracking-widest text-slate-400 uppercase">{t.short_name}</p>
                  </div>
                </div>
              ))}
              <span className="order-2 mt-3 grid size-11 shrink-0 place-items-center rounded-full bg-aurora font-display text-base font-black text-white italic shadow-[0_8px_30px_-6px_rgb(139_61_255/0.8)] sm:mt-0 sm:size-14 sm:text-lg">
                VS
              </span>
            </div>
            {match.scorecard?.result_text && (
              <p className="relative mt-6 rounded-xl bg-emerald-400/15 px-4 py-2.5 text-center text-sm font-semibold text-emerald-200 ring-1 ring-emerald-300/30">
                🏆 {match.scorecard.result_text}
              </p>
            )}
          </section>

          {/* match info */}
          <aside className="space-y-4 rounded-3xl glass p-5 text-sm sm:p-6">
            <p className="text-xs font-bold tracking-[0.2em] text-slate-500 uppercase">Match info</p>
            <p className="flex items-center gap-3 text-slate-200">
              <span className="grid size-9 place-items-center rounded-xl bg-white/10">
                <CalendarClock className="size-4" />
              </span>
              {formatDateTime(match.scheduled_at)} IST
            </p>
            {match.venue && (
              <p className="flex items-center gap-3 text-slate-200">
                <span className="grid size-9 place-items-center rounded-xl bg-white/10">
                  <MapPin className="size-4" />
                </span>
                {match.venue}
              </p>
            )}
            <p className="flex items-center gap-3 text-slate-200">
              <span className="grid size-9 place-items-center rounded-xl bg-white/10">
                <Hash className="size-4" />
              </span>
              {match.match_code} · {STAGE_LABELS[match.stage]}
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {match.scorecard?.scorecard_url && (
                <a href={match.scorecard.scorecard_url} target="_blank" rel="noreferrer" className="btn-glow px-4 py-2 text-xs">
                  <FileText className="size-4" /> Full scorecard
                </a>
              )}
              <button type="button" onClick={share} className="btn-ghost-light px-4 py-2 text-xs">
                <Share2 className="size-4" /> Share
              </button>
            </div>
          </aside>
        </div>
      </div>

      {extras.length > 0 && (
        <Rail title="More videos" subtitle="Highlights, interviews and more from this match">
          {extras.map((v, i) => (
            <a
              key={v.id}
              href={`https://www.youtube.com/watch?v=${v.youtube_video_id}`}
              target="_blank"
              rel="noreferrer"
              className="group w-[78vw] max-w-[320px] shrink-0 animate-fade-up snap-start sm:w-[300px]"
              style={{ animationDelay: `${i * 70}ms` }}
            >
              <div className="rounded-2xl bg-white/10 p-[2px] transition duration-500 group-hover:-translate-y-1.5 group-hover:bg-aurora group-hover:shadow-[0_18px_50px_-12px_rgb(139_61_255/0.7)]">
                <div className="relative aspect-video overflow-hidden rounded-[14px] bg-ink-800">
                  <img
                    src={v.thumbnail_url || `https://i.ytimg.com/vi/${v.youtube_video_id}/hqdefault.jpg`}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover transition duration-700 group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink-950/80 to-transparent" />
                  <span className="absolute top-1/2 left-1/2 grid size-12 -translate-1/2 scale-75 place-items-center rounded-full bg-aurora text-white opacity-0 transition duration-500 group-hover:scale-100 group-hover:opacity-100">
                    <Play className="ml-0.5 size-5 fill-current" />
                  </span>
                  <span className="absolute top-3 left-3 rounded-md bg-aurora px-2 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase">
                    {VIDEO_TYPE_LABELS[v.video_type]}
                  </span>
                  {v.duration_seconds && (
                    <span className="absolute right-3 bottom-3 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                      {formatDuration(v.duration_seconds)}
                    </span>
                  )}
                </div>
              </div>
              <p className="mt-3 line-clamp-2 px-1 text-sm font-semibold text-white">{v.title}</p>
            </a>
          ))}
        </Rail>
      )}

      {more.live.length > 0 && (
        <Rail title="Also live now" subtitle="Switch matches in one tap">
          {more.live.map((m, i) => (
            <MatchCard key={m.id} match={m} index={i} />
          ))}
        </Rail>
      )}
      {more.upcoming.length > 0 && (
        <Rail title="Up next" subtitle={match.tournament_name}>
          {more.upcoming.slice(0, 10).map((m, i) => (
            <MatchCard key={m.id} match={m} index={i} />
          ))}
        </Rail>
      )}
      {more.replays.length > 0 && (
        <Rail title="Watch more replays">
          {more.replays.slice(0, 10).map((m, i) => (
            <MatchCard key={m.id} match={m} index={i} />
          ))}
        </Rail>
      )}
    </div>
  );
}
