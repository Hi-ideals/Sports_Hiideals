import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Plus, CalendarDays, Users, MapPin } from 'lucide-react';
import PageHeader from '../../../components/ui/PageHeader';
import Button from '../../../components/ui/Button';
import { PageLoader } from '../../../components/ui/Spinner';
import { TournamentStatusBadge } from '../../../components/ui/StatusBadge';
import TournamentFormModal from './TournamentFormModal';
import TeamsPanel from '../teams/TeamsPanel';
import MatchesManager from '../matches/MatchesManager';
import MatchFormModal from '../matches/MatchFormModal';
import useAsync from '../../../hooks/useAsync';
import { useAuth } from '../../../context/AuthContext';
import { getTournament } from './tournament.service';
import { listTeams } from '../teams/team.service';
import { listMatches } from '../matches/match.service';
import { formatDate } from '../../../utils/format';

const TABS = [
  { key: 'fixtures', label: 'Fixtures', icon: CalendarDays },
  { key: 'teams', label: 'Teams', icon: Users },
];

export default function TournamentDetailPage() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState('fixtures');
  const [editOpen, setEditOpen] = useState(false);
  const [newMatchOpen, setNewMatchOpen] = useState(false);

  const { data, loading, error, reload } = useAsync(async () => {
    const [tournament, teams, matches] = await Promise.all([
      getTournament(id),
      listTeams(id),
      listMatches({ tournament_id: id, limit: 200 }),
    ]);
    return { tournament, teams, matches: matches.data };
  }, [id]);

  if (loading && !data) return <PageLoader />;
  if (error) return <p className="text-sm text-red-600">{error}</p>;

  const { tournament, teams, matches } = data;
  const addFixtureButton = isAdmin && (
    <Button icon={Plus} onClick={() => setNewMatchOpen(true)} disabled={teams.length < 2} title={teams.length < 2 ? 'Add at least two teams first' : undefined}>
      New fixture
    </Button>
  );

  return (
    <>
      <PageHeader
        title={tournament.name}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-mono font-semibold text-brand-700">{tournament.code_prefix}</span>
            <span>
              {formatDate(tournament.start_date)} – {formatDate(tournament.end_date)}
            </span>
            {tournament.venue && (
              <span className="flex items-center gap-1">
                <MapPin className="size-3.5" /> {tournament.venue}
              </span>
            )}
            <TournamentStatusBadge status={tournament.status} />
          </span>
        }
        actions={
          isAdmin && (
            <Button variant="secondary" icon={Pencil} onClick={() => setEditOpen(true)}>
              Edit
            </Button>
          )
        }
      >
        <Link to="/admin/tournaments" className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft className="size-4" /> Tournaments
        </Link>
      </PageHeader>

      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${
              tab === key ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Icon className="size-4" /> {label}
            <span className="rounded-full bg-slate-100 px-2 text-xs text-slate-600">
              {key === 'teams' ? teams.length : matches.length}
            </span>
          </button>
        ))}
      </div>

      {tab === 'fixtures' ? (
        <div className="card">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="card-title">Fixtures ({matches.length})</h2>
            {addFixtureButton}
          </div>
          <MatchesManager matches={matches} tournament={tournament} isAdmin={isAdmin} onChanged={reload} emptyAction={addFixtureButton} />
        </div>
      ) : (
        <TeamsPanel tournamentId={tournament.id} teams={teams} isAdmin={isAdmin} onChanged={reload} />
      )}

      <TournamentFormModal
        open={editOpen}
        tournament={tournament}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          reload();
        }}
      />
      <MatchFormModal
        open={newMatchOpen}
        tournament={tournament}
        onClose={() => setNewMatchOpen(false)}
        onSaved={() => {
          setNewMatchOpen(false);
          reload();
        }}
      />
    </>
  );
}
