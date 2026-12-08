import { useState } from 'react';
import toast from 'react-hot-toast';
import { Radio, RefreshCcw, Star, Trash2, ExternalLink, ListVideo, ShieldCheck } from 'lucide-react';
import Button from '../../../components/ui/Button';
import FormField from '../../../components/ui/FormField';
import EmptyState from '../../../components/ui/EmptyState';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import BroadcastPickerModal from './BroadcastPickerModal';
import { linkBroadcast, makePrimaryBroadcast, refreshBroadcast, unlinkBroadcast } from './broadcast.service';
import { getErrorMessage, getFieldErrors } from '../../../services/api';
import { formatDateTime } from '../../../utils/format';
import { BROADCAST_STATUS_LABELS, showWarnings, studioUrl, watchUrl } from '../../../utils/youtube';

const EMPTY = { youtube_broadcast_id: '', youtube_video_id: '', youtube_stream_id: '' };

export default function BroadcastPanel({ match, broadcasts, youtubeReady, isAdmin, onChanged }) {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [toUnlink, setToUnlink] = useState(null);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const save = async (payload) => {
    setSaving(true);
    setErrors({});
    try {
      const saved = await linkBroadcast(match.id, payload);
      toast.success(saved.source === 'verified' ? 'Broadcast linked and verified on YouTube' : 'Broadcast linked');
      showWarnings(saved.warnings);
      setForm(EMPTY);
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <h2 className="card-title">
          <Radio className="size-4 text-live" /> YouTube broadcast
        </h2>
        {youtubeReady && (
          <Button size="sm" variant="secondary" icon={ListVideo} onClick={() => setPickerOpen(true)}>
            Pick from channel
          </Button>
        )}
      </div>

      {broadcasts.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No broadcast linked"
          description={`Create the live event in YouTube Studio titled [${match.match_code}] ${match.team_a.name} vs ${match.team_b.name}, then link it here.`}
        />
      ) : (
        <ul className="divide-y divide-slate-100">
          {broadcasts.map((b) => (
            <li key={b.id} className="flex flex-wrap items-start gap-4 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-slate-900">{b.youtube_broadcast_id}</span>
                  {b.is_primary && (
                    <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-200">Primary</span>
                  )}
                  {b.source === 'verified' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                      <ShieldCheck className="size-3.5" /> Verified on YouTube
                    </span>
                  ) : (
                    <span className="text-xs text-amber-600">Not verified</span>
                  )}
                </div>
                {b.title && <p className="mt-1 text-sm text-slate-700">{b.title}</p>}
                <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-500 sm:grid-cols-3">
                  <div>
                    <dt className="inline">Lifecycle: </dt>
                    <dd className="inline font-medium text-slate-700">{BROADCAST_STATUS_LABELS[b.broadcast_status] || b.broadcast_status || '—'}</dd>
                  </div>
                  <div>
                    <dt className="inline">Privacy: </dt>
                    <dd className="inline font-medium text-slate-700">{b.privacy_status || '—'}</dd>
                  </div>
                  <div>
                    <dt className="inline">Video ID: </dt>
                    <dd className="inline font-mono text-slate-700">{b.youtube_video_id || '—'}</dd>
                  </div>
                  <div>
                    <dt className="inline">Stream ID: </dt>
                    <dd className="inline font-mono text-slate-700">{b.youtube_stream_id || '—'}</dd>
                  </div>
                  <div>
                    <dt className="inline">Scheduled: </dt>
                    <dd className="inline text-slate-700">{formatDateTime(b.scheduled_start)}</dd>
                  </div>
                  <div>
                    <dt className="inline">Linked by: </dt>
                    <dd className="inline text-slate-700">{b.linked_by_name || '—'}</dd>
                  </div>
                </dl>
                <div className="mt-2 flex gap-4 text-xs">
                  <a href={watchUrl(b.youtube_video_id || b.youtube_broadcast_id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-600 hover:underline">
                    <ExternalLink className="size-3" /> Watch on YouTube
                  </a>
                  <a href={studioUrl(b.youtube_broadcast_id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-600 hover:underline">
                    <ExternalLink className="size-3" /> YouTube Studio
                  </a>
                </div>
              </div>
              <div className="flex gap-1">
                {youtubeReady && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={RefreshCcw}
                    loading={busyId === `r${b.id}`}
                    title="Refresh from YouTube"
                    aria-label="Refresh from YouTube"
                    onClick={() => run(`r${b.id}`, () => refreshBroadcast(match.id, b.id), 'Broadcast refreshed')}
                  />
                )}
                {!b.is_primary && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Star}
                    loading={busyId === `p${b.id}`}
                    title="Make primary"
                    aria-label="Make primary"
                    onClick={() => run(`p${b.id}`, () => makePrimaryBroadcast(match.id, b.id), 'Primary broadcast updated')}
                  />
                )}
                {isAdmin && (
                  <Button size="sm" variant="ghost" icon={Trash2} title="Unlink" aria-label="Unlink broadcast" onClick={() => setToUnlink(b)} />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(form);
        }}
        className="grid gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-start"
        noValidate
      >
        <FormField label="Broadcast ID or YouTube link" htmlFor="b-id" required error={errors.youtube_broadcast_id}>
          <input id="b-id" className="input font-mono" value={form.youtube_broadcast_id} onChange={set('youtube_broadcast_id')} placeholder="https://youtube.com/live/… or 11-char ID" />
        </FormField>
        <FormField label="Video ID" htmlFor="b-video" error={errors.youtube_video_id} hint="Optional">
          <input id="b-video" className="input font-mono" value={form.youtube_video_id} onChange={set('youtube_video_id')} />
        </FormField>
        <FormField label="Stream ID" htmlFor="b-stream" error={errors.youtube_stream_id} hint="Optional">
          <input id="b-stream" className="input font-mono" value={form.youtube_stream_id} onChange={set('youtube_stream_id')} />
        </FormField>
        <Button type="submit" loading={saving} className="sm:mt-6">
          {broadcasts.length ? 'Link another' : 'Link broadcast'}
        </Button>
      </form>

      <BroadcastPickerModal
        open={pickerOpen}
        match={match}
        onClose={() => setPickerOpen(false)}
        onPick={(b) => {
          setPickerOpen(false);
          save({ youtube_broadcast_id: b.youtube_broadcast_id, youtube_stream_id: b.youtube_stream_id ?? '' });
        }}
      />
      <ConfirmDialog
        open={Boolean(toUnlink)}
        title="Unlink broadcast"
        message={`Unlink broadcast ${toUnlink?.youtube_broadcast_id} from ${match.match_code}? This is recorded in the audit log.`}
        confirmLabel="Unlink"
        loading={busyId === 'unlink'}
        onConfirm={async () => {
          await run('unlink', () => unlinkBroadcast(match.id, toUnlink.id), 'Broadcast unlinked');
          setToUnlink(null);
        }}
        onClose={() => setToUnlink(null)}
      />
    </section>
  );
}
