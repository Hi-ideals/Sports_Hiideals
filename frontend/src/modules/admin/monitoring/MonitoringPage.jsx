import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Database, MonitorPlay, Gauge, Layers, RefreshCcw, CircleCheck, CircleAlert, CircleX } from 'lucide-react';
import PageHeader from '../../../components/ui/PageHeader';
import Button from '../../../components/ui/Button';
import { PageLoader } from '../../../components/ui/Spinner';
import usePolling from '../../../hooks/usePolling';
import AlertsPanel from './AlertsPanel';
import JobsCard from '../dashboard/JobsCard';
import { getHealth, getQuota } from './monitoring.service';
import { getErrorMessage } from '../../../services/api';
import { formatDateTime } from '../../../utils/format';

const STATUS = {
  ok: { label: 'All systems normal', icon: CircleCheck, cls: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  degraded: { label: 'Degraded: needs attention', icon: CircleAlert, cls: 'border-amber-300 bg-amber-50 text-amber-800' },
  down: { label: 'Down: database unreachable', icon: CircleX, cls: 'border-rose-300 bg-rose-50 text-rose-800' },
};

const QUOTA_BAR = { ok: 'bg-emerald-500', warning: 'bg-amber-500', critical: 'bg-rose-500', exhausted: 'bg-rose-700' };

const uptime = (s) => {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};

function Tile({ icon: Icon, title, children, ok }) {
  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Icon className="size-4 text-brand-600" /> {title}
        {ok !== undefined && <span className={`ml-auto size-2.5 rounded-full ${ok ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-label={ok ? 'healthy' : 'attention'} />}
      </h2>
      <div className="mt-3 space-y-1 text-sm text-slate-600">{children}</div>
    </section>
  );
}

function QuotaChart({ history, limit }) {
  if (!history.length) return <p className="text-xs text-slate-400">No YouTube calls recorded yet.</p>;
  const max = Math.max(limit, ...history.map((d) => d.units));
  return (
    <div className="mt-3">
      <div className="flex h-20 items-end gap-1" role="img" aria-label="Quota units used per day">
        {history.map((d) => (
          <div key={d.day} className="group relative flex-1">
            <div className="w-full rounded-t bg-brand-500/80" style={{ height: `${Math.max(2, (d.units / max) * 80)}px` }} />
            <span className="pointer-events-none absolute bottom-full left-1/2 mb-1 hidden -translate-x-1/2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-white group-hover:block">
              {d.day}: {d.units} units, {d.calls} calls{d.errors ? `, ${d.errors} errors` : ''}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-400">
        <span>{history[0].day}</span>
        <span>{history[history.length - 1].day}</span>
      </div>
    </div>
  );
}

export default function MonitoringPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const { data, error, loading, reload } = usePolling(
    async () => {
      const [health, quota] = await Promise.all([getHealth(), getQuota(14)]);
      return { health, quota };
    },
    30000,
  );

  const refreshAll = () => {
    reload();
    setRefreshKey((k) => k + 1);
  };

  if (loading && !data) return <PageLoader />;
  if (error && !data) return <p className="text-sm text-red-600">{getErrorMessage(error)}</p>;

  const { health, quota } = data;
  const st = STATUS[health.status];
  const StIcon = st.icon;
  const q = quota.today;
  const activeChannels = health.youtube.connections.filter((c) => c.status === 'active').length;

  return (
    <>
      <PageHeader
        title="Monitoring"
        description="System health, YouTube quota, background workers and alerts. Refreshes every 30 seconds."
        actions={
          <Button variant="secondary" icon={RefreshCcw} onClick={refreshAll}>
            Refresh
          </Button>
        }
      />

      <div className={`flex flex-wrap items-center gap-3 rounded-xl border px-5 py-4 ${st.cls}`}>
        <StIcon className="size-6" />
        <div>
          <p className="font-semibold">{st.label}</p>
          <p className="text-xs opacity-80">
            Checked {formatDateTime(health.checked_at)} · API up {uptime(health.server.uptime_seconds)} · Node {health.server.node} ·{' '}
            {health.server.memory_mb} MB · {health.server.env}
          </p>
        </div>
        {health.alerts && (
          <p className="ml-auto text-sm font-medium">
            {health.alerts.open} open alert(s){health.alerts.critical ? `, ${health.alerts.critical} critical` : ''}
          </p>
        )}
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Tile icon={Database} title="Database" ok={health.database.ok}>
          <p>{health.database.ok ? 'Connected' : `Error: ${health.database.error}`}</p>
          <p className="text-xs text-slate-500">
            Latency {health.database.latency_ms} ms{health.database.size_mb != null && ` · size ${health.database.size_mb} MB`}
          </p>
        </Tile>

        <Tile icon={MonitorPlay} title="YouTube" ok={health.youtube.configured && activeChannels > 0}>
          <p>{!health.youtube.configured ? 'Not configured' : activeChannels ? `${activeChannels} channel(s) connected` : 'No channel connected'}</p>
          {health.youtube.connections
            .filter((c) => c.status !== 'active')
            .map((c) => (
              <p key={c.youtube_channel_title} className="text-xs text-rose-600">
                {c.youtube_channel_title}: {c.status}
              </p>
            ))}
          <p className="text-xs text-slate-500">Push notifications {health.youtube.push_enabled ? 'on' : 'off (polling only)'}</p>
          <Link to="/admin/youtube" className="text-xs font-medium text-brand-600 hover:underline">
            Manage connection
          </Link>
        </Tile>

        <Tile icon={Gauge} title="YouTube quota today" ok={q.level === 'ok'}>
          <p>
            <span className="text-lg font-bold text-slate-900">{q.used.toLocaleString()}</span> / {q.limit.toLocaleString()} units ({q.percent}%)
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className={`h-full ${QUOTA_BAR[q.level]}`} style={{ width: `${Math.min(100, q.percent)}%` }} />
          </div>
          <p className="text-xs text-slate-500">Resets {formatDateTime(q.resets_at)} (midnight Pacific)</p>
          <QuotaChart history={quota.history} limit={q.limit} />
        </Tile>

        <Tile icon={Layers} title="Replay work queues" ok={!health.queues?.failed && !health.queues?.unmatched}>
          {health.queues ? (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              {[
                ['processing', 'Processing'],
                ['due_now', 'Due now'],
                ['blocked', 'Blocked'],
                ['failed', 'Failed'],
                ['unmatched', 'Unmatched'],
              ].map(([k, label]) => (
                <li key={k} className="flex justify-between">
                  <span>{label}</span>
                  <span className={`font-semibold ${health.queues[k] && ['failed', 'unmatched', 'blocked'].includes(k) ? 'text-rose-600' : 'text-slate-900'}`}>
                    {health.queues[k]}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p>—</p>
          )}
          <Link to="/admin/replays" className="text-xs font-medium text-brand-600 hover:underline">
            Open replay queues
          </Link>
        </Tile>
      </div>

      <div className="mt-6">
        <AlertsPanel refreshKey={refreshKey} onChanged={reload} />
      </div>

      <JobsCard key={refreshKey} />
    </>
  );
}
