import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2, Users } from 'lucide-react';
import Button from '../../../components/ui/Button';
import EmptyState from '../../../components/ui/EmptyState';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import TeamAvatar from '../../../components/TeamAvatar';
import TeamFormModal from './TeamFormModal';
import { deleteTeam } from './team.service';
import { getErrorMessage } from '../../../services/api';

export default function TeamsPanel({ tournamentId, teams, isAdmin, onChanged }) {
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
      await deleteTeam(toDelete.id);
      toast.success('Team deleted');
      setToDelete(null);
      onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="card">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <h2 className="card-title">Teams ({teams.length})</h2>
        {isAdmin && (
          <Button size="sm" icon={Plus} onClick={openCreate}>
            Add team
          </Button>
        )}
      </div>

      {teams.length === 0 ? (
        <EmptyState icon={Users} title="No teams yet" description="Add the teams taking part before creating fixtures." />
      ) : (
        <ul className="grid gap-px bg-slate-100 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((team) => (
            <li key={team.id} className="flex items-center gap-3 bg-white px-5 py-3">
              <TeamAvatar team={team} size="size-10" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{team.name}</p>
                <p className="text-xs text-slate-500">
                  {team.short_name} · {team.match_count} fixtures
                </p>
              </div>
              {isAdmin && (
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Pencil}
                    aria-label={`Edit ${team.name}`}
                    onClick={() => {
                      setEditing(team);
                      setFormOpen(true);
                    }}
                  />
                  <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Delete ${team.name}`} onClick={() => setToDelete(team)} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <TeamFormModal
        open={formOpen}
        tournamentId={tournamentId}
        team={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          onChanged();
        }}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete team"
        message={`Delete "${toDelete?.name}"? Teams used in fixtures cannot be deleted.`}
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
