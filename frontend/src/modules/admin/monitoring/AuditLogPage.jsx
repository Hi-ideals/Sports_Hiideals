import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ChevronDown, ChevronRight, Download, ScrollText, Search } from 'lucide-react';
import PageHeader from '../../../components/ui/PageHeader';
import Button from '../../../components/ui/Button';
import EmptyState from '../../../components/ui/EmptyState';
import Spinner from '../../../components/ui/Spinner';
import useAsync from '../../../hooks/useAsync';
import { downloadAuditCsv, getAuditFacets, listAuditLogs } from './monitoring.service';
import { getErrorMessage } from '../../../services/api';
import { formatDateTime } from '../../../utils/format';

const EMPTY = { action: '', entity_type: '', user_id: '', from: '', to: '', search: '' };

/** Only send filters that are set; dates become a whole-day range. */
const toParams = (f, page) => ({
  ...(f.action && { action: f.action }),
  ...(f.entity_type && { entity_type: f.entity_type }),
  ...(f.user_id && { user_id: f.user_id }),
  ...(f.from && { from: new Date(`${f.from}T00:00:00`).toISOString() }),
  ...(f.to && { to: new Date(`${f.to}T23:59:59.999`).toISOString() }),
  ...(f.search && { search: f.search }),
  page,
  limit: 50,
});

/** Group actions by prefix ("match.", "video.") for the dropdown. */
const groupActions = (actions) => {
  const groups = {};
  for (const a of actions) {
    const g = a.action.split('.')[0];
    (groups[g] ||= []).push(a);
  }
  return groups;
};

function Changes({ oldValues, newValues }) {
  const keys = [...new Set([...Object.keys(oldValues || {}), ...Object.keys(newValues || {})])];
  if (!keys.length) return <p className="text-xs text-slate-400">No values recorded.</p>;
  const show = (v) => (v === undefined ? '—' : typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v));
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-left text-slate-500">
          <th className="w-1/4 py-1 pr-3 font-medium">Field</th>
          <th className="w-3/8 py-1 pr-3 font-medium">Before</th>
          <th className="py-1 font-medium">After</th>
        </tr>
      </thead>
      <tbody>
        {keys.map((k) => {
          const before = oldValues?.[k];
          const after = newValues?.[k];
          const changed = JSON.stringify(before) !== JSON.stringify(after);
          return (
            <tr key={k} className="align-top">
              <td className="py-1 pr-3 font-mono text-slate-600">{k}</td>
              <td className={`py-1 pr-3 font-mono break-all ${changed && oldValues ? 'text-rose-700' : 'text-slate-500'}`}>{show(before)}</td>
              <td className={`py-1 font-mono break-all ${changed ? 'text-emerald-700' : 'text-slate-500'}`}>{show(after)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function AuditLogPage() {
  const { data: facets } = useAsync(() => getAuditFacets(), []);
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [list, setList] = useState({ data: [], meta: null });
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await listAuditLogs(toParams(filters, page));
        if (!cancelled) setList(res);
      } catch (err) {
        if (!cancelled) toast.error(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, filters.search ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [filters, page]);

  const set = (k) => (e) => {
    setPage(1);
    setFilters({ ...filters, [k]: e.target.value });
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const { page: _p, limit: _l, ...params } = toParams(filters, 1);
      await downloadAuditCsv(params);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const meta = list.meta;
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every admin action and automatic status change: who, what, when, and the values before and after."
        actions={
          <Button variant="secondary" icon={Download} loading={exporting} onClick={exportCsv}>
            Export CSV
          </Button>
        }
      />

      <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <select className="input" value={filters.action} onChange={set('action')} aria-label="Action">
          <option value="">All actions</option>
          {facets &&
            Object.entries(groupActions(facets.actions)).map(([group, actions]) => (
              <optgroup key={group} label={group}>
                <option value={`${group}.`}>All {group} actions</option>
                {actions.map((a) => (
                  <option key={a.action} value={a.action}>
                    {a.action} ({a.count})
                  </option>
                ))}
              </optgroup>
            ))}
        </select>
        <select className="input" value={filters.entity_type} onChange={set('entity_type')} aria-label="Record type">
          <option value="">All record types</option>
          {facets?.entity_types.map((e) => (
            <option key={e.entity_type} value={e.entity_type}>
              {e.entity_type} ({e.count})
            </option>
          ))}
        </select>
        <select className="input" value={filters.user_id} onChange={set('user_id')} aria-label="User">
          <option value="">All users and system</option>
          {facets?.users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.count})
            </option>
          ))}
        </select>
        <input type="date" className="input" value={filters.from} onChange={set('from')} aria-label="From date" />
        <input type="date" className="input" value={filters.to} onChange={set('to')} aria-label="To date" />
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Search values" value={filters.search} onChange={set('search')} aria-label="Search values" />
        </div>
        {hasFilters && (
          <button
            className="text-left text-xs font-medium text-brand-600 hover:underline sm:col-span-2 lg:col-span-6"
            onClick={() => {
              setPage(1);
              setFilters(EMPTY);
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <section className="card mt-4 overflow-hidden">
        {loading && list.data.length === 0 ? (
          <div className="grid place-items-center py-14">
            <Spinner />
          </div>
        ) : list.data.length === 0 ? (
          <EmptyState icon={ScrollText} title="No audit entries" description={hasFilters ? 'Nothing matches these filters.' : undefined} />
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="w-8 px-3 py-2.5" />
                  <th className="px-3 py-2.5">When</th>
                  <th className="px-3 py-2.5">Who</th>
                  <th className="px-3 py-2.5">Action</th>
                  <th className="px-3 py-2.5">Record</th>
                  <th className="hidden px-3 py-2.5 lg:table-cell">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.data.map((r) => (
                  <Fragment key={r.id}>
                    <tr className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(open === r.id ? null : r.id)}>
                      <td className="px-3 py-2 text-slate-400">
                        {open === r.id ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-600">{formatDateTime(r.created_at)}</td>
                      <td className="px-3 py-2">{r.user_name ?? <span className="text-slate-400 italic">System</span>}</td>
                      <td className="px-3 py-2 font-mono text-xs text-slate-800">{r.action}</td>
                      <td className="px-3 py-2 text-xs">
                        {r.match_code ? (
                          <Link to={`/admin/matches/${r.entity_id}`} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-brand-700 hover:underline">
                            {r.match_code}
                          </Link>
                        ) : (
                          <span className="text-slate-600">
                            {r.entity_type}
                            {r.entity_id ? ` #${r.entity_id}` : ''}
                          </span>
                        )}
                      </td>
                      <td className="hidden px-3 py-2 font-mono text-xs text-slate-500 lg:table-cell">{r.ip_address ?? '—'}</td>
                    </tr>
                    {open === r.id && (
                      <tr className="bg-slate-50/70">
                        <td />
                        <td colSpan={5} className="px-3 py-3">
                          <Changes oldValues={r.old_values} newValues={r.new_values} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {meta && meta.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-sm text-slate-600">
            <span>
              Page {meta.page} of {meta.pages} · {meta.total} entries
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
    </>
  );
}
