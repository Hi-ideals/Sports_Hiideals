import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Activity, Play } from 'lucide-react';
import Button from '../../../components/ui/Button';
import useAsync from '../../../hooks/useAsync';
import { getJobsStatus, runJobNow } from '../system/system.service';
import { getErrorMessage } from '../../../services/api';
import { formatDateTime } from '../../../utils/format';
import { describeJobResult } from '../../../utils/youtube';

const JOB_INFO = {
  'live-monitor': { label: 'Live monitor', what: 'Reads broadcast status around match time (LIVE / ended).' },
  'replay-sync': { label: 'Replay discovery', what: 'Scans the channel uploads for new recordings and maps them to matches.' },
  'archive-check': { label: 'Replay checks', what: 'Checks processing, privacy and embedding, then publishes or retries.' },
  'push-renew': { label: 'Push renewal', what: 'Keeps the YouTube upload notifications subscribed.' },
  'health-check': { label: 'Health check', what: 'Checks the channel, quota, matches and queues, and raises or clears alerts.', local: true },
};

const LOG_STYLES = {
  success: 'text-emerald-600',
  partial: 'text-amber-600',
  failed: 'text-rose-600',
  started: 'text-slate-500',
};

/** Background worker health and the latest YouTube sync events. */
export default function JobsCard() {
  const { data, loading, error, reload } = useAsync(() => getJobsStatus(), []);
  const [running, setRunning] = useState(null);

  const runNow = async (name) => {
    setRunning(name);
    try {
      const result = await runJobNow(name);
      toast(`${JOB_INFO[name]?.label ?? name}: ${describeJobResult(result)}`, { icon: 'ℹ️' });
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setRunning(null);
    }
  };

  const stateOf = (job) => {
    if (!data.enabled) return { text: 'Disabled', cls: 'text-slate-500' };
    if (!data.youtube_configured && !JOB_INFO[job.name]?.local) return { text: 'Waiting for YouTube setup', cls: 'text-amber-600' };
    if (job.last_error) return { text: 'Error', cls: 'text-rose-600' };
    if (job.running) return { text: 'Running now', cls: 'text-brand-600' };
    return { text: 'OK', cls: 'text-emerald-600' };
  };

  return (
    <section className="card mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <h2 className="card-title">
          <Activity className="size-4 text-brand-600" /> Background jobs
        </h2>
        <Link to="/admin/replays" className="text-sm font-medium text-brand-600 hover:underline">
          Replay queues
        </Link>
      </div>
      {loading && !data ? (
        <p className="px-5 py-4 text-sm text-slate-500">Loading…</p>
      ) : error ? (
        <p className="px-5 py-4 text-sm text-red-600">{error}</p>
      ) : (
        <div className="grid gap-6 px-5 py-4 lg:grid-cols-5">
          <ul className="space-y-3 lg:col-span-3">
            {data.jobs.map((job) => {
              const state = stateOf(job);
              return (
                <li key={job.name} className="flex flex-wrap items-start gap-3 rounded-lg p-3 ring-1 ring-slate-200">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {JOB_INFO[job.name]?.label ?? job.name}{' '}
                      <span className={`ml-1 text-xs font-semibold ${state.cls}`}>{state.text}</span>
                    </p>
                    <p className="text-xs text-slate-500">{JOB_INFO[job.name]?.what}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Every {job.interval_seconds}s · last run {formatDateTime(job.last_started_at)} · {describeJobResult(job.last_result)}
                    </p>
                    {job.last_error && <p className="mt-1 text-xs text-rose-600">{job.last_error}</p>}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Play}
                    loading={running === job.name}
                    disabled={Boolean(running)}
                    onClick={() => runNow(job.name)}
                  >
                    Run now
                  </Button>
                </li>
              );
            })}
          </ul>
          <div className="lg:col-span-2">
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Recent sync events</p>
            {data.recent_sync_logs.length === 0 ? (
              <p className="text-sm text-slate-400">No events yet.</p>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto text-xs">
                {data.recent_sync_logs.map((l) => (
                  <li key={l.id}>
                    <span className={`font-semibold uppercase ${LOG_STYLES[l.status]}`}>{l.status}</span>{' '}
                    <span className="text-slate-500">{l.sync_type.replace('_', ' ')}</span>{' '}
                    <span className="text-slate-400">{formatDateTime(l.created_at)}</span>
                    <p className="text-slate-600">{l.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
