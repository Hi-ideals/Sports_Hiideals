import { Link } from 'react-router-dom';
import { AlertOctagon, AlertTriangle, ArrowRight } from 'lucide-react';
import usePolling from '../../../hooks/usePolling';
import { getAlertSummary } from './monitoring.service';

/** Dashboard strip shown while there are open warning / critical alerts. */
export default function AlertBanner() {
  const { data } = usePolling(() => getAlertSummary(), 60000);
  if (!data || !(data.critical || data.warning)) return null;
  const critical = data.critical > 0;
  const Icon = critical ? AlertOctagon : AlertTriangle;
  return (
    <Link
      to="/admin/monitoring"
      className={`group relative mb-6 flex animate-fade-up items-center gap-3 overflow-hidden rounded-2xl px-4 py-3 text-sm ring-1 transition hover:-translate-y-0.5 hover:shadow-lg ${
        critical
          ? 'bg-gradient-to-r from-rose-50 via-white to-rose-50 text-rose-800 ring-rose-200 hover:shadow-rose-200/60'
          : 'bg-gradient-to-r from-amber-50 via-white to-orange-50 text-amber-800 ring-amber-200 hover:shadow-amber-200/60'
      }`}
    >
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-md ${
          critical ? 'bg-gradient-to-br from-rose-500 to-red-600' : 'bg-gradient-to-br from-amber-400 to-orange-500'
        }`}
      >
        <Icon className="size-5" />
      </span>
      <span className="font-semibold">
        {critical && `${data.critical} critical`}
        {critical && data.warning ? ' and ' : ''}
        {data.warning ? `${data.warning} warning` : ''} alert(s) need attention
      </span>
      <span className="ml-auto flex items-center gap-1 text-xs font-bold">
        Open monitoring <ArrowRight className="size-4 transition group-hover:translate-x-1" />
      </span>
    </Link>
  );
}
