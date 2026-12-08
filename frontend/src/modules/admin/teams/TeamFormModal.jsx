import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import FormField from '../../../components/ui/FormField';
import { createTeam, updateTeam } from './team.service';
import { getErrorMessage, getFieldErrors } from '../../../services/api';

const EMPTY = { name: '', short_name: '', logo_url: '' };

export default function TeamFormModal({ open, tournamentId, team, onClose, onSaved }) {
  const isEdit = Boolean(team);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(team ? { name: team.name, short_name: team.short_name, logo_url: team.logo_url ?? '' } : EMPTY);
  }, [open, team]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const saved = isEdit ? await updateTeam(team.id, form) : await createTeam(tournamentId, form);
      toast.success(isEdit ? 'Team updated' : 'Team added');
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
      size="sm"
      title={isEdit ? 'Edit team' : 'Add team'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="team-form" loading={saving}>
            {isEdit ? 'Save' : 'Add team'}
          </Button>
        </>
      }
    >
      <form id="team-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField label="Team name" htmlFor="team-name" required error={errors.name}>
          <input id="team-name" className="input" value={form.name} onChange={set('name')} />
        </FormField>
        <FormField label="Short name" htmlFor="team-short" required error={errors.short_name} hint="2–12 letters/digits, e.g. BB">
          <input id="team-short" className="input font-mono uppercase" maxLength={12} value={form.short_name} onChange={set('short_name')} />
        </FormField>
        <FormField label="Logo URL" htmlFor="team-logo" error={errors.logo_url}>
          <input id="team-logo" type="url" className="input" value={form.logo_url} onChange={set('logo_url')} placeholder="https://…" />
        </FormField>
      </form>
    </Modal>
  );
}
