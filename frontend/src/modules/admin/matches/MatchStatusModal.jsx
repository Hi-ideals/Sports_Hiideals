import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import FormField from '../../../components/ui/FormField';
import { MatchStatusBadge } from '../../../components/ui/StatusBadge';
import { updateMatchStatus } from './match.service';
import { getErrorMessage } from '../../../services/api';
import { MATCH_STATUS_LABELS } from '../../../utils/format';

/** Manual status override for exception handling. Every change is audit-logged. */
export default function MatchStatusModal({ open, match, onClose, onSaved }) {
  const [status, setStatus] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && match) {
      setStatus(match.match_status);
      setReason('');
    }
  }, [open, match]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await updateMatchStatus(match.id, { match_status: status, reason });
      toast.success('Status updated');
      onSaved(saved);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!match) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={`Change status · ${match.match_code}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="status-form" loading={saving} disabled={status === match.match_status}>
            Update status
          </Button>
        </>
      }
    >
      <form id="status-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          Current: <MatchStatusBadge status={match.match_status} />
        </div>
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Status normally changes automatically from YouTube. Use this only to fix exceptions. The change is recorded in the audit log.
        </p>
        <FormField label="New status" htmlFor="s-status">
          <select id="s-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            {Object.entries(MATCH_STATUS_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Reason" htmlFor="s-reason">
          <textarea id="s-reason" rows={2} className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}
