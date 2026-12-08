import { useState } from 'react';
import toast from 'react-hot-toast';
import { Film, RefreshCcw, Trash2, ExternalLink, CheckCircle2, XCircle, EyeOff, Clock } from 'lucide-react';
import Button from '../../../components/ui/Button';
import FormField from '../../../components/ui/FormField';
import EmptyState from '../../../components/ui/EmptyState';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import CheckStatusPill from './CheckStatusPill';
import { linkVideo, retryVideo, unlinkVideo, unpublishVideo } from './video.service';
import { getErrorMessage, getFieldErrors } from '../../../services/api';
import { VIDEO_TYPE_LABELS, formatDuration, showWarnings, watchUrl } from '../../../utils/youtube';
import { formatDateTime } from '../../../utils/format';

function VideoChecks({ v }) {
  if (v.is_published) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
        <CheckCircle2 className="size-3.5" /> Shown on the match page since {formatDateTime(v.published_at)}
      </span>
    );
  }
  if (v.check_status === 'ready' && v.auto_publish === false) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-slate-600">
        <EyeOff className="size-3.5" /> Passes every check, but an admin unpublished it
      </span>
    );
  }
  if (v.eligibility.eligible) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
        <CheckCircle2 className="size-3.5" /> Ready to publish
      </span>
    );
  }
  return (
    <ul className="space-y-0.5">
      {v.eligibility.reasons.map((r) => (
        <li key={r} className="flex items-center gap-1 text-amber-700">
          <XCircle className="size-3.5 shrink-0" /> {r}
        </li>
      ))}
    </ul>
  );
}

export default function VideosPanel({ match, videos, youtubeReady, isAdmin, onChanged }) {
  const [form, setForm] = useState({ youtube_video_id: '', video_type: 'full_replay' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [toUnlink, setToUnlink] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const saved = await linkVideo(match.id, form);
      toast.success(saved.is_published ? 'Video linked and published' : 'Video linked');
      showWarnings(saved.warnings);
      setForm({ youtube_video_id: '', video_type: form.video_type });
      onChanged();
    } catch (err) {
      setErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const run = async (id, fn, message) => {
    setBusyId(id);
    try {
      const res = await fn();
      toast.success(message);
      showWarnings(res?.warnings);
      onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="card">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="card-title">
          <Film className="size-4 text-brand-600" /> Replay & videos
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Replays are found and published automatically once YouTube has finished processing them and every check passes.
          Visitors never see a video that fails a check.
        </p>
      </div>

      {videos.length === 0 ? (
        <EmptyState
          icon={Film}
          title="No videos linked"
          description="After the broadcast ends, its recording is detected and checked automatically. You can also link a video by ID."
        />
      ) : (
        <ul className="divide-y divide-slate-100">
          {videos.map((v) => (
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
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">{VIDEO_TYPE_LABELS[v.video_type]}</span>
                  <span className="font-mono text-sm font-semibold">{v.youtube_video_id}</span>
                  <CheckStatusPill video={v} />
                  {v.source === 'discovered' && <span className="text-xs text-slate-400">auto-detected</span>}
                </div>
                {v.title && <p className="mt-1 truncate text-sm text-slate-700">{v.title}</p>}
                <p className="mt-1 text-xs text-slate-500">
                  Duration {formatDuration(v.duration_seconds)} · Privacy {v.privacy_status || '—'} · Embeddable{' '}
                  {v.embeddable == null ? '—' : v.embeddable ? 'yes' : 'no'} · Processing {v.processing_status || '—'}
                </p>
                <div className="mt-2 text-xs">
                  <VideoChecks v={v} />
                </div>
                {!v.is_published && v.next_check_at && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <Clock className="size-3" /> Next check {formatDateTime(v.next_check_at)}
                    {v.check_attempts > 0 && ` · attempt ${v.check_attempts}`}
                  </p>
                )}
                {v.last_error && <p className="mt-1 text-xs text-rose-600">{v.last_error}</p>}
                <a
                  href={watchUrl(v.youtube_video_id)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-xs text-brand-600 hover:underline"
                >
                  <ExternalLink className="size-3" /> Open on YouTube
                </a>
              </div>
              {isAdmin && (
                <div className="flex flex-wrap gap-1">
                  {v.auto_publish ? (
                    <>
                      {youtubeReady && !v.is_published && (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={RefreshCcw}
                          loading={busyId === v.id}
                          title="Check on YouTube now"
                          onClick={() => run(v.id, () => retryVideo(match.id, v.id), 'Video checked')}
                        >
                          Check now
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={EyeOff}
                        loading={busyId === `u${v.id}`}
                        title="Hide from the match page and stop automatic publishing"
                        onClick={() => run(`u${v.id}`, () => unpublishVideo(match.id, v.id), 'Video unpublished')}
                      >
                        Unpublish
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={CheckCircle2}
                      loading={busyId === v.id}
                      title="Turn automatic publishing back on and check now"
                      onClick={() => run(v.id, () => retryVideo(match.id, v.id), 'Publishing turned back on')}
                    >
                      Publish again
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" icon={Trash2} title="Unlink" aria-label="Unlink video" onClick={() => setToUnlink(v)} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {isAdmin && (
        <form
          onSubmit={handleSubmit}
          className="grid gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-4 sm:grid-cols-[2fr_1fr_auto] sm:items-start"
          noValidate
        >
          <FormField label="Video ID or YouTube link" htmlFor="v-id" required error={errors.youtube_video_id}>
            <input
              id="v-id"
              className="input font-mono"
              value={form.youtube_video_id}
              onChange={(e) => setForm({ ...form, youtube_video_id: e.target.value })}
              placeholder="https://youtu.be/… or 11-char ID"
            />
          </FormField>
          <FormField label="Type" htmlFor="v-type">
            <select id="v-type" className="input" value={form.video_type} onChange={(e) => setForm({ ...form, video_type: e.target.value })}>
              {Object.entries(VIDEO_TYPE_LABELS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </FormField>
          <Button type="submit" loading={saving} className="sm:mt-6">
            Link video
          </Button>
        </form>
      )}

      <ConfirmDialog
        open={Boolean(toUnlink)}
        title="Unlink video"
        message={`Unlink ${toUnlink?.youtube_video_id} from ${match.match_code}? It moves to the unmatched queue and is hidden from visitors.`}
        confirmLabel="Unlink"
        loading={busyId === 'unlink'}
        onConfirm={async () => {
          await run('unlink', () => unlinkVideo(match.id, toUnlink.id), 'Video unlinked');
          setToUnlink(null);
        }}
        onClose={() => setToUnlink(null)}
      />
    </section>
  );
}
