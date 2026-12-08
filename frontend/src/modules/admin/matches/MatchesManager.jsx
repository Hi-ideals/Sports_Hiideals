import { useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarDays } from 'lucide-react';
import EmptyState from '../../../components/ui/EmptyState';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import MatchesTable from './MatchesTable';
import MatchFormModal from './MatchFormModal';
import MatchStatusModal from './MatchStatusModal';
import { deleteMatch } from './match.service';
import { getErrorMessage } from '../../../services/api';

/**
 * Fixtures table with edit / status / delete actions.
 * `tournament` is optional: when absent (all-fixtures view) it is derived from each row.
 */
export default function MatchesManager({ matches, tournament, isAdmin, showTournament, onChanged, emptyAction }) {
  const [editing, setEditing] = useState(null); // { match, tournament }
  const [statusMatch, setStatusMatch] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const tournamentOf = (m) => tournament ?? { id: m.tournament_id, code_prefix: m.code_prefix, venue: null };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteMatch(toDelete.id);
      toast.success(`Fixture ${toDelete.match_code} deleted`);
      setToDelete(null);
      onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  if (matches.length === 0) {
    return <EmptyState icon={CalendarDays} title="No fixtures found" action={emptyAction} />;
  }

  return (
    <>
      <MatchesTable
        matches={matches}
        showTournament={showTournament}
        isAdmin={isAdmin}
        onEdit={(m) => setEditing({ match: m, tournament: tournamentOf(m) })}
        onStatus={setStatusMatch}
        onDelete={setToDelete}
      />
      <MatchFormModal
        open={Boolean(editing)}
        match={editing?.match}
        tournament={editing?.tournament}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          onChanged();
        }}
      />
      <MatchStatusModal
        open={Boolean(statusMatch)}
        match={statusMatch}
        onClose={() => setStatusMatch(null)}
        onSaved={() => {
          setStatusMatch(null);
          onChanged();
        }}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete fixture"
        message={`Delete fixture ${toDelete?.match_code}? Only upcoming fixtures without a linked broadcast can be deleted.`}
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}
