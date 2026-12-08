import { useState } from 'react';
import toast from 'react-hot-toast';
import { BellRing } from 'lucide-react';
import Button from '../../../components/ui/Button';
import useAsync from '../../../hooks/useAsync';
import { getPushStatus, subscribePush } from './youtube.service';
import { getErrorMessage } from '../../../services/api';
import { formatDateTime } from '../../../utils/format';

/** Optional instant upload notifications (WebSub). Polling keeps working without them. */
export default function PushPanel({ connections, isAdmin }) {
  const { data, loading, error, reload } = useAsync(() => getPushStatus(), []);
  const [subscribing, setSubscribing] = useState(false);

  const subscribe = async () => {
    setSubscribing(true);
    try {
      const res = await subscribePush();
      toast.success(res.message);
      setTimeout(reload, 3000);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <section className="card mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="card-title">
            <BellRing className="size-4 text-brand-600" /> Upload notifications
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Optional. YouTube tells the server about new uploads within seconds. Without it, new uploads are found by the regular playlist scan.
          </p>
        </div>
        {isAdmin && data?.enabled && (
          <Button size="sm" variant="secondary" loading={subscribing} onClick={subscribe} disabled={!connections.length}>
            Subscribe now
          </Button>
        )}
      </div>
      {loading && !data ? (
        <p className="px-5 py-4 text-sm text-slate-500">Loading…</p>
      ) : error ? (
        <p className="px-5 py-4 text-sm text-red-600">{error}</p>
      ) : (
        <div className="space-y-4 px-5 py-4 text-sm">
          {data.enabled ? (
            <>
              <p className="text-slate-700">
                Callback URL <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{data.callback_url}</code>
              </p>
              <ul className="space-y-1">
                {connections.map((c) => (
                  <li key={c.id} className="text-xs text-slate-600">
                    <span className="font-medium text-slate-800">{c.youtube_channel_title}</span>:{' '}
                    {c.push_expires_at ? (
                      <span className="text-emerald-700">subscribed until {formatDateTime(c.push_expires_at)}</span>
                    ) : (
                      <span className="text-amber-700">not subscribed yet</span>
                    )}
                    {c.push_last_error && <span className="text-rose-600"> · {c.push_last_error}</span>}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-slate-600">
              <span className="font-semibold text-slate-800">Off.</span> {data.hint}
            </p>
          )}
          {data.recent.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Recent notifications</p>
              <ul className="space-y-1 text-xs text-slate-600">
                {data.recent.map((n) => (
                  <li key={n.id}>
                    <span className="text-slate-400">{formatDateTime(n.received_at)}</span>{' '}
                    <span className="font-mono">{n.youtube_video_id ?? '—'}</span> {n.kind === 'deleted' && '(deleted)'} · {n.result ?? 'processing…'}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
