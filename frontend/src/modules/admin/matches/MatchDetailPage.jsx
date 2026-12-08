import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, CalendarClock, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import PageHeader from '../../../components/ui/PageHeader';
import { PageLoader } from '../../../components/ui/Spinner';
import { MatchStatusBadge } from '../../../components/ui/StatusBadge';
import TeamAvatar from '../../../components/TeamAvatar';
import BroadcastPanel from '../broadcasts/BroadcastPanel';
import VideosPanel from '../videos/VideosPanel';
import LiveControlPanel from './LiveControlPanel';
import ScorecardPanel from './ScorecardPanel';
import useAsync from '../../../hooks/useAsync';
import { useAuth } from '../../../context/AuthContext';
import { getMatch } from './match.service';
import { listBroadcasts } from '../broadcasts/broadcast.service';
import { listVideos } from '../videos/video.service';
import { getYoutubeStatus } from '../youtube/youtube.service';
import { STAGE_LABELS, formatDateTime } from '../../../utils/format';

/** Admin view of one fixture: YouTube broadcast and replay associations. */
export default function MatchDetailPage() {
  const { id } = useParams();
  const { isAdmin } = useAuth();

  const { data, loading, error, reload } = useAsync(async () => {
    const [match, broadcasts, videos, youtube] = await Promise.all([
      getMatch(id),
      listBroadcasts(id),
      listVideos(id),
      getYoutubeStatus(),
    ]);
    return { match, broadcasts, videos, youtube };
  }, [id]);

  if (loading && !data) return <PageLoader />;
  if (error) return <p className="text-sm text-red-600">{error}</p>;

  const { match, broadcasts, videos, youtube } = data;
  const youtubeReady = youtube.configured && youtube.connections.some((c) => c.status === 'active');
  const suggestedTitle = `[${match.match_code}] ${match.team_a.name} vs ${match.team_b.name}`;

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-brand-700">{match.match_code}</span>
            <MatchStatusBadge status={match.match_status} />
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>{match.tournament_name}</span>
            <span>{STAGE_LABELS[match.stage]}</span>
            <span className="flex items-center gap-1">
              <CalendarClock className="size-3.5" /> {formatDateTime(match.scheduled_at)}
            </span>
            {match.venue && (
              <span className="flex items-center gap-1">
                <MapPin className="size-3.5" /> {match.venue}
              </span>
            )}
          </span>
        }
      >
        <Link to={`/admin/tournaments/${match.tournament_id}`} className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft className="size-4" /> {match.tournament_name}
        </Link>
      </PageHeader>

      <div className="card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-4">
          <TeamAvatar team={match.team_a} size="size-12" />
          <div>
            <p className="font-semibold text-slate-900">{match.team_a.name}</p>
            <p className="text-xs text-slate-400">vs</p>
            <p className="font-semibold text-slate-900">{match.team_b.name}</p>
          </div>
          <TeamAvatar team={match.team_b} size="size-12" />
        </div>
        <div className="max-w-md text-sm">
          <p className="text-xs font-medium text-slate-500">Use this exact title for the YouTube live event</p>
          <div className="mt-1 flex items-center gap-2">
            <code className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-800">{suggestedTitle}</code>
            <button
              onClick={() => navigator.clipboard?.writeText(suggestedTitle).then(() => toast.success('Title copied'))}
              className="text-slate-500 hover:text-slate-800"
              aria-label="Copy title"
            >
              <Copy className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {match.status_reason && (
        <p className="mb-6 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">Status note: {match.status_reason}</p>
      )}

      {!youtubeReady && (
        <p className="mb-6 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600">
          {youtube.configured ? 'No YouTube channel is connected' : 'YouTube is not configured yet'}: links are saved but not verified.{' '}
          <Link to="/admin/youtube" className="font-medium text-brand-600 hover:underline">
            YouTube settings
          </Link>
        </p>
      )}

      <div className="space-y-6">
        <LiveControlPanel match={match} youtubeReady={youtubeReady} onChanged={reload} />
        <BroadcastPanel match={match} broadcasts={broadcasts} youtubeReady={youtubeReady} isAdmin={isAdmin} onChanged={reload} />
        <VideosPanel match={match} videos={videos} youtubeReady={youtubeReady} isAdmin={isAdmin} onChanged={reload} />
        <ScorecardPanel key={JSON.stringify(match.scorecard)} match={match} isAdmin={isAdmin} onChanged={reload} />
      </div>
    </>
  );
}
