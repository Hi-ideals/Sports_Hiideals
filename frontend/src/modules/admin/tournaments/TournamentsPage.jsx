import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Trophy, Pencil, Trash2, Search } from 'lucide-react';
import PageHeader from '../../../components/ui/PageHeader';
import Button from '../../../components/ui/Button';
import EmptyState from '../../../components/ui/EmptyState';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import { PageLoader } from '../../../components/ui/Spinner';
import { TournamentStatusBadge } from '../../../components/ui/StatusBadge';
import TournamentFormModal from './TournamentFormModal';
import useAsync from '../../../hooks/useAsync';
import { useAuth } from '../../../context/AuthContext';
import { deleteTournament, listTournaments } from './tournament.service';
import { getErrorMessage } from '../../../services/api';
import { formatDate } from '../../../utils/format';

export default function TournamentsPage() {
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState('');
  const { data: tournaments, loading, error, reload } = useAsync(() => listTournaments(search ? { search } : {}), [search]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteTournament(toDelete.id);
      toast.success('Tournament deleted');
      setToDelete(null);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Tournaments"
        description="Each tournament has its own teams, fixtures and match-code prefix."
        actions={isAdmin && <Button icon={Plus} onClick={openCreate}>New tournament</Button>}
      />

      <div className="card">
        <div className="border-b border-slate-100 p-4">
          <div className="relative max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              className="input pl-9"
              placeholder="Search by name or code…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <PageLoader />
        ) : error ? (
          <p className="p-5 text-sm text-red-600">{error}</p>
        ) : tournaments.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No tournaments found"
            description="Create your first tournament to start adding teams and fixtures."
            action={isAdmin && <Button icon={Plus} onClick={openCreate}>New tournament</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="table-th">Tournament</th>
                  <th className="table-th">Code prefix</th>
                  <th className="table-th">Dates</th>
                  <th className="table-th">Teams</th>
                  <th className="table-th">Fixtures</th>
                  <th className="table-th">Status</th>
                  {isAdmin && <th className="table-th text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tournaments.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="table-td">
                      <Link to={`/admin/tournaments/${t.id}`} className="group flex items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-aurora font-display text-sm font-black text-white shadow-[0_6px_16px_-6px_rgb(139_61_255/0.7)] transition group-hover:scale-105 group-hover:rotate-[-4deg]">
                          {t.name.slice(0, 1)}
                        </span>
                        <span>
                          <span className="block font-semibold text-slate-900 transition group-hover:text-glow-violet">{t.name}</span>
                          {t.venue && <span className="block text-xs text-slate-500">{t.venue}</span>}
                        </span>
                      </Link>
                    </td>
                    <td className="table-td">
                      <span className="rounded-md bg-violet-50 px-2 py-1 font-mono text-xs font-bold text-violet-700 ring-1 ring-violet-100">{t.code_prefix}</span>
                    </td>
                    <td className="table-td text-xs">
                      {formatDate(t.start_date)} – {formatDate(t.end_date)}
                    </td>
                    <td className="table-td">
                      <span className="inline-grid min-w-8 place-items-center rounded-full bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-700">{t.team_count}</span>
                    </td>
                    <td className="table-td">
                      <span className="inline-grid min-w-8 place-items-center rounded-full bg-fuchsia-50 px-2 py-0.5 text-xs font-bold text-fuchsia-700">{t.match_count}</span>
                    </td>
                    <td className="table-td">
                      <TournamentStatusBadge status={t.status} />
                    </td>
                    {isAdmin && (
                      <td className="table-td text-right">
                        <div className="inline-flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={Pencil}
                            aria-label={`Edit ${t.name}`}
                            onClick={() => {
                              setEditing(t);
                              setFormOpen(true);
                            }}
                          />
                          <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Delete ${t.name}`} onClick={() => setToDelete(t)} />
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <TournamentFormModal
        open={formOpen}
        tournament={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          reload();
        }}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete tournament"
        message={`Delete "${toDelete?.name}" with all its teams and fixtures? This cannot be undone.`}
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}
