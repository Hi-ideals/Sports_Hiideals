import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { BellRing, Check, CheckCheck, AlertOctagon, AlertTriangle, Info } from 'lucide-react';
import Button from '../../../components/ui/Button';
import EmptyState from '../../../components/ui/EmptyState';
import { useAuth } from '../../../context/AuthContext';
import { acknowledgeAlert, listAlerts, resolveAlert } from './monitoring.service';
import { getErrorMessage } from '../../../services/api';
import { formatDateTime } from '../../../utils/format';

const SEVERITY = {
  critical: { icon: AlertOctagon, cls: 'text-rose-600', badge: 'bg-rose-100 text-rose-700' },
  warning: { icon: AlertTriangle, cls: 'text-amber-600', badge: 'bg-amber-100 text-amber-700' },
  info: { icon: Info, cls: 'text-sky-600', badge: 'bg-sky-100 text-sky-700' },
};

const entityLink = (a) => {
  if (a.entity_type === 'match' && a.entity_id) return `/admin/matches/${a.entity_id}`;
  if (a.category === 'replay') return '/admin/replays';
  if (a.category === 'youtube') return '/admin/youtube';
  return null;
};

/** Open / resolved admin alerts with acknowledge and resolve actions. */
export default function AlertsPanel({ refreshKey, onChanged }) {
  const { isAdmin } = useAuth();
  const [status, setStatus] = useState('open');
  const [list, setList] = useState({ data: [], meta: null });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try {
      setList(await listAlerts({ status, limit: 50 }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const act = async (key, id, fn, message) => {
    setBusy(key);
    try {
      await fn(id);
      toast.success(message);
      load();
      onChanged?.();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <h2 className="card-title">
          <BellRing className="size-4 text-brand-600" /> Alerts
        </h2>
        <div className="flex rounded-lg bg-slate-100 p-0.5 text-sm" role="tablist">
          {['open', 'resolved', 'all'].map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={status === s}
              onClick={() => setStatus(s)}
              className={`rounded-md px-3 py-1 capitalize ${status === s ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <p className="px-5 py-6 text-sm text-slate-500">Loading…</p>
      ) : list.data.length === 0 ? (
        <EmptyState icon={CheckCheck} title={status === 'open' ? 'No open alerts' : 'No alerts'} description={status === 'open' ? 'Everything the health check watches is fine.' : undefined} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {list.data.map((a) => {
            const sev = SEVERITY[a.severity];
            const Icon = sev.icon;
            const link = entityLink(a);
            return (
              <li key={a.id} className={`flex flex-wrap items-start gap-3 px-5 py-3 ${a.resolved_at ? 'opacity-60' : ''}`}>
                <Icon className={`mt-0.5 size-5 shrink-0 ${sev.cls}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {link ? (
                      <Link to={link} className="hover:underline">
                        {a.title}
                      </Link>
                    ) : (
                      a.title
                    )}{' '}
                    <span className={`ml-1 rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase ${sev.badge}`}>{a.severity}</span>
                  </p>
                  {a.message && <p className="mt-0.5 text-xs text-slate-600">{a.message}</p>}
                  <p className="mt-1 text-xs text-slate-400">
                    {a.category} · first {formatDateTime(a.first_seen_at)}
                    {a.occurrences > 1 && ` · seen ${a.occurrences}× (last ${formatDateTime(a.last_seen_at)})`}
                    {a.acknowledged_at && ` · acknowledged by ${a.acknowledged_by_name ?? 'admin'}`}
                    {a.resolved_at && ` · resolved ${formatDateTime(a.resolved_at)}${a.resolved_by_name ? ` by ${a.resolved_by_name}` : ' automatically'}`}
                  </p>
                </div>
                {!a.resolved_at && (
                  <div className="flex gap-1">
                    {!a.acknowledged_at && a.severity !== 'info' && (
                      <Button size="sm" variant="ghost" icon={Check} loading={busy === `a${a.id}`} onClick={() => act(`a${a.id}`, a.id, acknowledgeAlert, 'Alert acknowledged')}>
                        Acknowledge
                      </Button>
                    )}
                    {isAdmin && (
                      <Button size="sm" variant="ghost" icon={CheckCheck} loading={busy === `r${a.id}`} onClick={() => act(`r${a.id}`, a.id, resolveAlert, 'Alert resolved')}>
                        Resolve
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
