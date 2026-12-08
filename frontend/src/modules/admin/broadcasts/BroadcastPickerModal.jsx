import { useEffect, useState } from 'react';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import { PageLoader } from '../../../components/ui/Spinner';
import { listChannelBroadcasts } from '../youtube/youtube.service';
import { getErrorMessage } from '../../../services/api';
import { formatDateTime } from '../../../utils/format';
import { BROADCAST_STATUS_LABELS } from '../../../utils/youtube';

/** Lists broadcasts on the connected channel so an operator can pick the one for this match. */
export default function BroadcastPickerModal({ open, match, onClose, onPick }) {
  const [state, setState] = useState({ loading: true, error: '', data: null });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setState({ loading: true, error: '', data: null });
    listChannelBroadcasts({ tournament_id: match.tournament_id })
      .then((data) => !cancelled && setState({ loading: false, error: '', data }))
      .catch((err) => !cancelled && setState({ loading: false, error: getErrorMessage(err), data: null }));
    return () => {
      cancelled = true;
    };
  }, [open, match.tournament_id]);

  const { loading, error, data } = state;

  return (
    <Modal open={open} onClose={onClose} size="lg" title={`Pick a broadcast for ${match.match_code}`}>
      {loading ? (
        <PageLoader label="Loading broadcasts from YouTube…" />
      ) : error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : data.items.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">
          No broadcasts on “{data.channel.title}”. Create one in YouTube Studio titled [{match.match_code}] Team A vs Team B.
        </p>
      ) : (
        <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
          {data.items.map((b) => {
            const codeMatches = b.match_code_in_title === match.match_code;
            const linkedElsewhere = b.linked_match && b.linked_match.match_id !== match.id;
            return (
              <li key={b.youtube_broadcast_id} className="flex items-center gap-3 py-3">
                {b.thumbnail_url && <img src={b.thumbnail_url} alt="" className="h-12 w-20 shrink-0 rounded object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{b.title}</p>
                  <p className="text-xs text-slate-500">
                    {BROADCAST_STATUS_LABELS[b.broadcast_status] || b.broadcast_status} · {b.privacy_status} ·{' '}
                    {formatDateTime(b.scheduled_start)}
                  </p>
                  <p className="text-xs">
                    {codeMatches ? (
                      <span className="text-emerald-600">Title has [{match.match_code}]</span>
                    ) : b.match_code_in_title ? (
                      <span className="text-amber-600">Title has a different code: {b.match_code_in_title}</span>
                    ) : (
                      <span className="text-slate-400">No match code in title</span>
                    )}
                    {b.linked_match && <span className="ml-2 text-slate-500">· linked to {b.linked_match.match_code}</span>}
                  </p>
                </div>
                <Button size="sm" variant={codeMatches ? 'primary' : 'secondary'} disabled={linkedElsewhere} onClick={() => onPick(b)}>
                  {b.linked_match?.match_id === match.id ? 'Re-sync' : 'Use'}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
