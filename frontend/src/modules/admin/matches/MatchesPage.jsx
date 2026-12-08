import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import Button from '../../../components/ui/Button';
import MatchFormModal from './MatchFormModal';
import PageHeader from '../../../components/ui/PageHeader';
import { PageLoader } from '../../../components/ui/Spinner';
import MatchesManager from './MatchesManager';
import useAsync from '../../../hooks/useAsync';
import { useAuth } from '../../../context/AuthContext';
import { listMatches } from './match.service';
import { listTournaments } from '../tournaments/tournament.service';
import { MATCH_STATUS_LABELS } from '../../../utils/format';

/** All fixtures across tournaments, with filters kept in the URL. */
export default function MatchesPage() {
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const filters = {
    tournament_id: params.get('tournament_id') || '',
    status: params.get('status') || '',
    search: params.get('search') || '',
    page: Number(params.get('page') || 1),
  };

  const { data: tournaments } = useAsync(() => listTournaments(), []);
  const { data, loading, error, reload } = useAsync(
    () =>
      listMatches({
        ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '')),
        limit: 50,
      }),
    [filters.tournament_id, filters.status, filters.search, filters.page],
  );

  const setFilter = (key) => (e) => {
    const next = new URLSearchParams(params);
    if (e.target.value) next.set(key, e.target.value);
    else next.delete(key);
    next.delete('page');
    setParams(next, { replace: true });
  };

  const goToPage = (page) => {
    const next = new URLSearchParams(params);
    next.set('page', page);
    setParams(next);
  };

  return (
    <>
      <PageHeader
        title="Fixtures"
        description="All matches across tournaments. Add a match here or from a tournament page."
        actions={
          isAdmin && (
            <Button icon={Plus} onClick={() => setAdding(true)}>
              Add match
            </Button>
          )
        }
      />

      <div className="card">
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <select className="input max-w-56" value={filters.tournament_id} onChange={setFilter('tournament_id')} aria-label="Tournament">
            <option value="">All tournaments</option>
            {tournaments?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select className="input max-w-48" value={filters.status} onChange={setFilter('status')} aria-label="Status">
            <option value="">All statuses</option>
            {Object.entries(MATCH_STATUS_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <input
            type="search"
            className="input max-w-64"
            placeholder="Search code or team…"
            defaultValue={filters.search}
            onKeyDown={(e) => e.key === 'Enter' && setFilter('search')(e)}
            onBlur={setFilter('search')}
          />
        </div>

        {loading ? (
          <PageLoader />
        ) : error ? (
          <p className="p-5 text-sm text-red-600">{error}</p>
        ) : (
          <>
            <MatchesManager
              matches={data.data}
              isAdmin={isAdmin}
              showTournament={!filters.tournament_id}
              onChanged={reload}
              emptyAction={
                isAdmin && (
                  <Button icon={Plus} onClick={() => setAdding(true)}>
                    Add your first match
                  </Button>
                )
              }
            />
            {data.meta.pages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-sm text-slate-600">
                <span>
                  Page {data.meta.page} of {data.meta.pages} · {data.meta.total} fixtures
                </span>
                <div className="flex gap-2">
                  <button className="rounded-md border px-3 py-1 disabled:opacity-40" disabled={data.meta.page <= 1} onClick={() => goToPage(data.meta.page - 1)}>
                    Previous
                  </button>
                  <button
                    className="rounded-md border px-3 py-1 disabled:opacity-40"
                    disabled={data.meta.page >= data.meta.pages}
                    onClick={() => goToPage(data.meta.page + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      <MatchFormModal
        open={adding}
        tournaments={(tournaments || []).filter((t) => t.status !== 'archived')}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          reload();
        }}
      />
    </>
  );
}
