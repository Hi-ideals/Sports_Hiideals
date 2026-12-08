import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, X, Users } from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import FormField from '../../../components/ui/FormField';
import TeamAvatar from '../../../components/TeamAvatar';
import { createMatch, updateMatch } from './match.service';
import { listTeams, createTeam } from '../teams/team.service';
import { getErrorMessage, getFieldErrors } from '../../../services/api';
import { STAGE_LABELS, toDateTimeLocal } from '../../../utils/format';

const EMPTY = { match_number: '', stage: 'league', team_a_id: '', team_b_id: '', scheduled_at: '', venue: '' };
const EMPTY_TEAM = { name: '', short_name: '' };

/**
 * Create or edit a fixture (match).
 * - tournament: the tournament the fixture belongs to. When omitted (Fixtures page),
 *   the form shows a tournament picker from `tournaments`.
 * - match: when editing
 * Teams can be added inline, so a match can be created without leaving the form.
 */
export default function MatchFormModal({ open, tournament: fixedTournament, tournaments = [], match, onClose, onSaved }) {
  const isEdit = Boolean(match);
  const [tournamentId, setTournamentId] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [teams, setTeams] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [teamForm, setTeamForm] = useState(null); // null = closed, else { name, short_name }
  const [teamErrors, setTeamErrors] = useState({});
  const [addingTeam, setAddingTeam] = useState(false);

  const tournament = fixedTournament || tournaments.find((t) => String(t.id) === String(tournamentId)) || null;

  // Reset when opened; preselect the only / first tournament on the Fixtures page.
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setTeamForm(null);
    if (!fixedTournament) setTournamentId((prev) => prev || (tournaments[0]?.id ? String(tournaments[0].id) : ''));
  }, [open, fixedTournament, tournaments]);

  useEffect(() => {
    if (!open || !tournament) {
      setTeams([]);
      return;
    }
    setForm(
      match
        ? {
            match_number: match.match_number,
            stage: match.stage,
            team_a_id: match.team_a_id,
            team_b_id: match.team_b_id,
            scheduled_at: toDateTimeLocal(match.scheduled_at),
            venue: match.venue ?? '',
          }
        : { ...EMPTY, venue: tournament.venue ?? '' },
    );
    listTeams(tournament.id)
      .then(setTeams)
      .catch((err) => toast.error(getErrorMessage(err)));
  }, [open, tournament?.id, match]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const codeLocked = isEdit && (match.match_status !== 'UPCOMING' || match.broadcast_count > 0 || match.video_count > 0);
  const previewCode =
    tournament && form.match_number ? `${tournament.code_prefix}-M${String(form.match_number).padStart(2, '0')}` : null;

  const handleAddTeam = async () => {
    setTeamErrors({});
    const name = teamForm.name.trim();
    const short = teamForm.short_name.trim().toUpperCase();
    if (name.length < 2) return setTeamErrors({ name: 'Enter the team name' });
    if (short.length < 2) return setTeamErrors({ short_name: '2–5 letters, e.g. BB' });
    setAddingTeam(true);
    try {
      const team = await createTeam(tournament.id, { name, short_name: short });
      setTeams((list) => [...list, team].sort((a, b) => a.name.localeCompare(b.name)));
      // Fill the first empty slot so the admin can go straight on.
      setForm((f) => (!f.team_a_id ? { ...f, team_a_id: team.id } : !f.team_b_id ? { ...f, team_b_id: team.id } : f));
      setTeamForm({ ...EMPTY_TEAM });
      toast.success(`Team ${team.name} added`);
    } catch (err) {
      setTeamErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
    } finally {
      setAddingTeam(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    if (!tournament) return setErrors({ tournament_id: 'Choose a tournament' });
    if (!form.scheduled_at) return setErrors({ scheduled_at: 'Enter the scheduled date and time' });
    setSaving(true);
    try {
      const payload = {
        ...form,
        scheduled_at: new Date(form.scheduled_at).toISOString(),
        match_number: form.match_number === '' ? undefined : Number(form.match_number),
        team_a_id: Number(form.team_a_id) || undefined,
        team_b_id: Number(form.team_b_id) || undefined,
      };
      if (codeLocked) delete payload.match_number;
      const saved = isEdit ? await updateMatch(match.id, payload) : await createMatch({ ...payload, tournament_id: tournament.id });
      toast.success(isEdit ? 'Match updated' : `Match ${saved.match_code} created`);
      onSaved(saved);
    } catch (err) {
      setErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const teamOptions = (excludeId) =>
    teams
      .filter((t) => String(t.id) !== String(excludeId))
      .map((t) => (
        <option key={t.id} value={t.id}>
          {t.name} ({t.short_name})
        </option>
      ));

  const teamA = teams.find((t) => String(t.id) === String(form.team_a_id));
  const teamB = teams.find((t) => String(t.id) === String(form.team_b_id));
  const noTournaments = !fixedTournament && tournaments.length === 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={isEdit ? `Edit match ${match.match_code}` : 'Add match'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="match-form" loading={saving} disabled={noTournaments}>
            {isEdit ? 'Save changes' : 'Create match'}
          </Button>
        </>
      }
    >
      {noTournaments ? (
        <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          Create a tournament first – every match belongs to one.{' '}
          <Link to="/admin/tournaments" className="font-semibold underline" onClick={onClose}>
            Go to Tournaments
          </Link>
        </div>
      ) : (
        <form id="match-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
          {!fixedTournament && !isEdit && (
            <FormField label="Tournament" htmlFor="m-tournament" required error={errors.tournament_id}>
              <select id="m-tournament" className="input" value={tournamentId} onChange={(e) => setTournamentId(e.target.value)}>
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.code_prefix})
                  </option>
                ))}
              </select>
            </FormField>
          )}

          {/* teams */}
          <div className="rounded-2xl bg-gradient-to-br from-violet-50 via-white to-sky-50 p-4 ring-1 ring-violet-100">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <Users className="size-4 text-glow-violet" /> Teams
              </p>
              {tournament && !teamForm && (
                <button type="button" onClick={() => setTeamForm({ ...EMPTY_TEAM })} className="link-accent flex items-center gap-1 text-xs">
                  <Plus className="size-3.5" /> Add a new team
                </button>
              )}
            </div>

            {teamForm && (
              <div className="mb-4 grid animate-fade-up gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200 sm:grid-cols-[1fr_8rem_auto] sm:items-start">
                <FormField label="Team name" htmlFor="t-name" error={teamErrors.name}>
                  <input
                    id="t-name"
                    className="input"
                    placeholder="e.g. Bidar Warriors"
                    value={teamForm.name}
                    onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTeam())}
                    autoFocus
                  />
                </FormField>
                <FormField label="Short name" htmlFor="t-short" error={teamErrors.short_name}>
                  <input
                    id="t-short"
                    className="input uppercase"
                    placeholder="BW"
                    maxLength={5}
                    value={teamForm.short_name}
                    onChange={(e) => setTeamForm({ ...teamForm, short_name: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTeam())}
                  />
                </FormField>
                <div className="flex gap-2 sm:pt-7">
                  <Button size="sm" icon={Plus} loading={addingTeam} onClick={handleAddTeam}>
                    Add
                  </Button>
                  <Button size="sm" variant="ghost" icon={X} aria-label="Close" onClick={() => setTeamForm(null)} />
                </div>
              </div>
            )}

            {tournament && teams.length < 2 && !teamForm && (
              <p className="mb-3 text-sm text-amber-700">
                This tournament has {teams.length === 0 ? 'no teams' : 'only one team'} yet – click <b>Add a new team</b>.
              </p>
            )}

            <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
              <FormField label="Team A" htmlFor="m-team-a" required error={errors.team_a_id}>
                <div className="flex items-center gap-2">
                  {teamA && <TeamAvatar team={teamA} size="size-9" />}
                  <select id="m-team-a" className="input" value={form.team_a_id} onChange={set('team_a_id')}>
                    <option value="">Select team…</option>
                    {teamOptions(form.team_b_id)}
                  </select>
                </div>
              </FormField>
              <span className="hidden pb-3 text-center font-display text-sm font-black text-slate-300 italic sm:block">VS</span>
              <FormField label="Team B" htmlFor="m-team-b" required error={errors.team_b_id}>
                <div className="flex items-center gap-2">
                  {teamB && <TeamAvatar team={teamB} size="size-9" />}
                  <select id="m-team-b" className="input" value={form.team_b_id} onChange={set('team_b_id')}>
                    <option value="">Select team…</option>
                    {teamOptions(form.team_a_id)}
                  </select>
                </div>
              </FormField>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Scheduled date & time" htmlFor="m-when" required error={errors.scheduled_at} hint="Your local time">
              <input id="m-when" type="datetime-local" className="input" value={form.scheduled_at} onChange={set('scheduled_at')} />
            </FormField>

            <FormField label="Stage" htmlFor="m-stage" error={errors.stage}>
              <select id="m-stage" className="input" value={form.stage} onChange={set('stage')}>
                {Object.entries(STAGE_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Venue" htmlFor="m-venue" error={errors.venue}>
              <input id="m-venue" className="input" value={form.venue} onChange={set('venue')} />
            </FormField>

            <FormField
              label="Match number"
              htmlFor="m-number"
              error={errors.match_number}
              hint={
                codeLocked
                  ? 'Locked: the match code is already in use'
                  : previewCode
                    ? `Match code: ${previewCode}`
                    : 'Optional – leave empty to use the next number'
              }
            >
              <input
                id="m-number"
                type="number"
                min={1}
                className="input"
                value={form.match_number}
                onChange={set('match_number')}
                disabled={codeLocked}
              />
            </FormField>
          </div>
        </form>
      )}
    </Modal>
  );
}
