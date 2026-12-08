import { useState } from 'react';
import toast from 'react-hot-toast';
import { FileText } from 'lucide-react';
import Button from '../../../components/ui/Button';
import FormField from '../../../components/ui/FormField';
import { saveScorecard } from './match.service';
import { getErrorMessage, getFieldErrors } from '../../../services/api';

const fromMatch = (m) => ({
  result_text: m.scorecard?.result_text ?? '',
  scorecard_url: m.scorecard?.scorecard_url ?? '',
  provider: m.scorecard?.provider ?? '',
  external_match_id: m.scorecard?.external_match_id ?? '',
});

export default function ScorecardPanel({ match, isAdmin, onChanged }) {
  const [form, setForm] = useState(() => fromMatch(match));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (f) => (e) => setForm({ ...form, [f]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      await saveScorecard(match.id, form);
      toast.success('Scorecard saved');
      onChanged();
    } catch (err) {
      setErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="card-title">
          <FileText className="size-4 text-brand-600" /> Result & scorecard
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">Shown on the public match page next to the replay.</p>
      </div>
      <form onSubmit={handleSubmit} className="grid gap-4 px-5 py-4 sm:grid-cols-2" noValidate>
        <FormField label="Result" htmlFor="sc-result" error={errors.result_text} className="sm:col-span-2">
          <input id="sc-result" className="input" value={form.result_text} onChange={set('result_text')} placeholder="Bengaluru Blasters won by 5 wickets" disabled={!isAdmin} />
        </FormField>
        <FormField label="Scorecard link" htmlFor="sc-url" error={errors.scorecard_url}>
          <input id="sc-url" type="url" className="input" value={form.scorecard_url} onChange={set('scorecard_url')} placeholder="https://…" disabled={!isAdmin} />
        </FormField>
        <FormField label="Scoring provider" htmlFor="sc-provider" error={errors.provider}>
          <input id="sc-provider" className="input" value={form.provider} onChange={set('provider')} placeholder="e.g. CricHeroes" disabled={!isAdmin} />
        </FormField>
        {isAdmin && (
          <div className="sm:col-span-2">
            <Button type="submit" loading={saving}>
              Save
            </Button>
          </div>
        )}
      </form>
    </section>
  );
}
