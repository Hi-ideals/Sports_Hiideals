import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Film, RefreshCcw, Search, Link2, EyeOff, Eye, ExternalLink, CheckCircle2 } from 'lucide-react';
import PageHeader from '../../../components/ui/PageHeader';
import Button from '../../../components/ui/Button';
import EmptyState from '../../../components/ui/EmptyState';
import Spinner from '../../../components/ui/Spinner';
import { MatchStatusBadge } from '../../../components/ui/StatusBadge';
import CheckStatusPill from '../videos/CheckStatusPill';
import MapVideoModal from './MapVideoModal';
import { useAuth } from '../../../context/AuthContext';
import { getQueueSummary, listQueue, retryVideo, setVideoIgnored, unpublishVideo } from '../videos/video.service';
import { syncNow } from '../youtube/youtube.service';
import { getErrorMessage } from '../../../services/api';
import { formatDateTime } from '../../../utils/format';
import { VIDEO_TYPE_LABELS, describeJobResult, formatDuration, showWarnings, watchUrl } from '../../../utils/youtube';

const TABS = [
  { key: 'unmatched', label: 'Unmatched', hint: 'Videos found on the channel that could not be matched to a fixture automatically.' },
  { key: 'processing', label: 'Processing', hint: 'Linked to a match, waiting for YouTube to finish processing. Checked again automatically with backoff.' },
  { key: 'blocked', label: 'Blocked', hint: 'Finished on YouTube but not allowed on the website: private, embedding off, or unpublished by an admin.' },
  { key: 'failed', label: 'Failed', hint: 'Upload failed, was rejected or deleted, or never became ready. Fix it on YouTube, then retry.' },
  { key: 'published', label: 'Published', hint: 'Shown on the public match page. Still re-checked every 6 hours.' },
  { key: 'ignored', label: 'Ignored', hint: 'Channel uploads that are not related to a fixture.' },
];

const LIMIT = 25;

export default function ReplaysPage() {
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const queue = TABS.some((t) => t.key === params.get('queue')) ? params.get('queue') : 'unmatched';
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [counts, setCounts] = useState(null);
  const [list, setList] = useState({ data: [], meta: null });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [toMap, setToMap] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [summary, res] = await Promise.all([
        getQueueSummary(),
        listQueue({ queue, search: search || undefined, page, limit: LIMIT }),
      ]);
      setCounts(summary);
      setList(res);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [queue, search, page]);

  useEffect(() => {
    const t = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const selectTab = (key) => {
    setPage(1);
    setParams({ queue: key }, { replace: true });
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const { discovery, archive } = await syncNow();
      toast(`Discovery: ${describeJobResult(discovery)}\nChecks: ${describeJobResult(archive)}`, { icon: 'ℹ️', duration: 7000 });
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSyncing(false);
    }
  };

  const run = async (id, fn, message) => {
    setBusyId(id);
    try {
      const res = await fn();
      toast.success(message);
      showWarnings(res?.warnings);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const tab = TABS.find((t) => t.key === queue);
  const meta = list.meta;

  return (
    <>
      <PageHeader
        title="Replays"
        description="Replay discovery and publishing across all matches. Most of this runs automatically; use this page for the exceptions."
        actions={
          <Button icon={RefreshCcw} loading={syncing} onClick={handleSync}>
            Sync with YouTube now
          </Button>
        }
      />

      <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 [scrollbar-width:none]" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={queue === t.key}
            onClick={() => selectTab(t.key)}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              queue === t.key ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
            <span
              className={`rounded-full px-1.5 py-0.5 text-xs ${
                (t.key === 'unmatched' || t.key === 'failed') && counts?.[t.key] ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {counts?.[t.key] ?? '·'}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">{tab.hint}</p>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Title, video ID or match code"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            aria-label="Search videos"
          />
        </div>
      </div>

      <section className="card mt-4">
        {loading && list.data.length === 0 ? (
          <div className="grid place-items-center py-14">
            <Spinner />
          </div>
        ) : list.data.length === 0 ? (
          <EmptyState icon={Film} title={`No ${tab.label.toLowerCase()} videos`} description={search ? 'Nothing matches your search.' : undefined} />
        ) : (
          <ul className={`divide-y divide-slate-100 ${loading ? 'opacity-60' : ''}`}>
            {list.data.map((v) => (
              <li key={v.id} className="flex flex-wrap items-start gap-4 px-5 py-4">
                {v.thumbnail_url ? (
                  <img src={v.thumbnail_url} alt="" className="h-16 w-28 shrink-0 rounded-md object-cover" />
                ) : (
                  <div className="grid h-16 w-28 shrink-0 place-items-center rounded-md bg-slate-100 text-slate-400">
                    <Film className="size-6" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {v.match_code ? (
                      <Link to={`/admin/matches/${v.match_id}`} className="font-mono text-xs font-semibold text-brand-700 hover:underline">
                        {v.match_code}
                      </Link>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">{v.tournament_name ?? 'No tournament'}</span>
                    )}
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">{VIDEO_TYPE_LABELS[v.video_type]}</span>
                    <CheckStatusPill video={v} />
                    {v.match_status && <MatchStatusBadge status={v.match_status} />}
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-slate-800">{v.title || v.youtube_video_id}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    <span className="font-mono">{v.youtube_video_id}</span> · {formatDuration(v.duration_seconds)} ·{' '}
                    {v.privacy_status || 'privacy —'}
                    {v.was_live_stream && ' · live stream'}
                    {v.youtube_published_at && ` · uploaded ${formatDateTime(v.youtube_published_at)}`}
                  </p>
                  {v.block_reason && !v.is_published && <p className="mt-1 text-xs text-amber-700">{v.block_reason}</p>}
                  {v.last_error && v.last_error !== v.block_reason && <p className="mt-1 text-xs text-rose-600">{v.last_error}</p>}
                  {!v.is_published && v.next_check_at && v.match_id && (
                    <p className="mt-1 text-xs text-slate-400">
                      Next check {formatDateTime(v.next_check_at)}
                      {v.check_attempts > 0 && ` · attempt ${v.check_attempts}`}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <a
                    href={watchUrl(v.youtube_video_id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    <ExternalLink className="size-3.5" /> YouTube
                  </a>
                  {isAdmin && !v.match_id && (
                    <>
                      <Button size="sm" variant="secondary" icon={Link2} onClick={() => setToMap(v)}>
                        Map to match
                      </Button>
                      {v.check_status === 'ignored' ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Eye}
                          loading={busyId === v.id}
                          onClick={() => run(v.id, () => setVideoIgnored(v.id, false), 'Moved back to the unmatched queue')}
                        >
                          Restore
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={EyeOff}
                          loading={busyId === v.id}
                          onClick={() => run(v.id, () => setVideoIgnored(v.id, true), 'Video ignored')}
                        >
                          Ignore
                        </Button>
                      )}
                    </>
                  )}
                  {isAdmin && v.match_id && !v.is_published && (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={v.auto_publish ? RefreshCcw : CheckCircle2}
                      loading={busyId === v.id}
                      onClick={() => run(v.id, () => retryVideo(v.match_id, v.id), 'Video checked')}
                    >
                      {v.auto_publish ? 'Check now' : 'Publish again'}
                    </Button>
                  )}
                  {isAdmin && v.match_id && v.is_published && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={EyeOff}
                      loading={busyId === v.id}
                      onClick={() => run(v.id, () => unpublishVideo(v.match_id, v.id), 'Video unpublished')}
                    >
                      Unpublish
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {meta && meta.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-sm text-slate-600">
            <span>
              Page {meta.page} of {meta.pages} · {meta.total} videos
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button size="sm" variant="secondary" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </section>

      {toMap && (
        <MapVideoModal
          video={toMap}
          onClose={() => setToMap(null)}
          onMapped={() => {
            setToMap(null);
            load();
          }}
        />
      )}
    </>
  );
}
