import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import FormField from '../../../components/ui/FormField';
import { createTournament, updateTournament } from './tournament.service';
import { getErrorMessage, getFieldErrors } from '../../../services/api';
import { TOURNAMENT_STATUS_LABELS, toDateInput } from '../../../utils/format';

const EMPTY = {
  name: '',
  code_prefix: '',
  season: '',
  venue: '',
  start_date: '',
  end_date: '',
  status: 'draft',
  youtube_channel_id: '',
  youtube_playlist_id: '',
  description: '',
};

export default function TournamentFormModal({ open, tournament, onClose, onSaved }) {
  const isEdit = Boolean(tournament);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      tournament
        ? Object.fromEntries(
            Object.keys(EMPTY).map((k) => [
              k,
              k.endsWith('_date') ? toDateInput(tournament[k]) : (tournament[k] ?? ''),
            ]),
          )
        : EMPTY,
    );
  }, [open, tournament]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const prefixLocked = isEdit && tournament.match_count > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const payload = { ...form };
      if (prefixLocked) delete payload.code_prefix;
      const saved = isEdit ? await updateTournament(tournament.id, payload) : await createTournament(payload);
      toast.success(isEdit ? 'Tournament updated' : 'Tournament created');
      onSaved(saved);
    } catch (err) {
      setErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={isEdit ? 'Edit tournament' : 'New tournament'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="tournament-form" loading={saving}>
            {isEdit ? 'Save changes' : 'Create tournament'}
          </Button>
        </>
      }
    >
      <form id="tournament-form" onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <FormField label="Tournament name" htmlFor="t-name" required error={errors.name} className="sm:col-span-2">
          <input id="t-name" className="input" value={form.name} onChange={set('name')} placeholder="Bengaluru Trophy 2026" />
        </FormField>

        <FormField
          label="Match code prefix"
          htmlFor="t-prefix"
          required
          error={errors.code_prefix}
          hint={prefixLocked ? 'Locked because fixtures already exist' : 'Codes will look like PREFIX-M01'}
        >
          <input
            id="t-prefix"
            className="input font-mono uppercase"
            value={form.code_prefix}
            onChange={set('code_prefix')}
            placeholder="BT2026"
            disabled={prefixLocked}
            maxLength={20}
          />
        </FormField>

        <FormField label="Season" htmlFor="t-season" error={errors.season}>
          <input id="t-season" className="input" value={form.season} onChange={set('season')} placeholder="2026" />
        </FormField>

        <FormField label="Venue / ground" htmlFor="t-venue" error={errors.venue}>
          <input id="t-venue" className="input" value={form.venue} onChange={set('venue')} />
        </FormField>

        <FormField label="Status" htmlFor="t-status" error={errors.status}>
          <select id="t-status" className="input" value={form.status} onChange={set('status')}>
            {Object.entries(TOURNAMENT_STATUS_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Start date" htmlFor="t-start" error={errors.start_date}>
          <input id="t-start" type="date" className="input" value={form.start_date} onChange={set('start_date')} />
        </FormField>

        <FormField label="End date" htmlFor="t-end" error={errors.end_date}>
          <input id="t-end" type="date" className="input" value={form.end_date} onChange={set('end_date')} />
        </FormField>

        <FormField label="YouTube channel ID" htmlFor="t-channel" error={errors.youtube_channel_id} hint="Optional. Set up fully in Phase 2.">
          <input id="t-channel" className="input font-mono" value={form.youtube_channel_id} onChange={set('youtube_channel_id')} placeholder="UC…" />
        </FormField>

        <FormField label="YouTube playlist ID" htmlFor="t-playlist" error={errors.youtube_playlist_id}>
          <input id="t-playlist" className="input font-mono" value={form.youtube_playlist_id} onChange={set('youtube_playlist_id')} placeholder="PL…" />
        </FormField>

        <FormField label="Description" htmlFor="t-desc" error={errors.description} className="sm:col-span-2">
          <textarea id="t-desc" rows={3} className="input" value={form.description} onChange={set('description')} />
        </FormField>
      </form>
    </Modal>
  );
}
