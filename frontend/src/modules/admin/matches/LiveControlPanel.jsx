import { useState } from 'react';
import toast from 'react-hot-toast';
import { Radio, Flag, RefreshCcw, ExternalLink } from 'lucide-react';
import Button from '../../../components/ui/Button';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import { MatchStatusBadge } from '../../../components/ui/StatusBadge';
import { confirmEnded, confirmLive } from './match.service';
import { runJobNow } from '../system/system.service';
import { getErrorMessage } from '../../../services/api';
import { formatDateTime } from '../../../utils/format';
import { BROADCAST_STATUS_LABELS } from '../../../utils/youtube';

/**
 * Operator controls for match day. Status normally changes automatically from YouTube;
 * the confirm buttons are the fallback when the broadcast is not detected.
 */
export default function LiveControlPanel({ match, youtubeReady, onChanged }) {
  const [busy, setBusy] = useState(null);
  const [confirming, setConfirming] = useState(null); // 'live' | 'end'
  const b = match.primary_broadcast;
  const status = match.match_status;

  const run = async (key, fn, success) => {
    setBusy(key);
    try {
      await fn();
      if (success) toast.success(success);
      onChanged();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(null);
      setConfirming(null);
    }
  };

  const checkNow = () =>
    run('check', async () => {
      const result = await runJobNow('live-monitor');
      if (result?.skipped) toast(result.skipped, { icon: 'ℹ️' });
      else if (result?.changes?.length) toast.success(result.changes.map((c) => `${c.match_code}: ${c.from} → ${c.to}`).join('\n'));
      else toast.success(`Checked ${result?.checked ?? 0} broadcast(s): no change`);
    });

  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <h2 className="card-title">
          <Radio className="size-4 text-live" /> Live control
        </h2>
        <a
          href={`/match/${match.match_code}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline"
        >
          <ExternalLink className="size-4" /> Public match page
        </a>
      </div>

      <div className="grid gap-4 px-5 py-4 sm:grid-cols-3">
        <div>
          <p className="text-xs text-slate-500">Match status</p>
          <div className="mt-1">
            <MatchStatusBadge status={status} />
          </div>
        </div>
        <div>
          <p className="text-xs text-slate-500">YouTube broadcast</p>
          <p className="mt-1 text-sm font-medium text-slate-800">
            {b ? BROADCAST_STATUS_LABELS[b.broadcast_status] || b.broadcast_status || 'Not checked yet' : 'Not linked'}
          </p>
          {b?.last_checked_at && <p className="text-xs text-slate-400">checked {formatDateTime(b.last_checked_at)}</p>}
        </div>
        <div>
          <p className="text-xs text-slate-500">Public player</p>
          <p className="mt-1 text-sm font-medium text-slate-800">
            {match.player ? (match.player.mode === 'live' ? 'Showing live stream' : 'Showing replay') : 'No player shown'}
          </p>
          {status === 'LIVE' && !match.player && b?.privacy_status === 'private' && (
            <p className="text-xs text-rose-600">Broadcast is private on YouTube, so it is not embedded.</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3">
        {['UPCOMING', 'FAILED', 'ENDED'].includes(status) && (
          <Button icon={Radio} onClick={() => setConfirming('live')} disabled={!b} title={!b ? 'Link a broadcast first' : undefined}>
            Confirm live
          </Button>
        )}
        {status === 'LIVE' && (
          <Button variant="secondary" icon={Flag} onClick={() => setConfirming('end')}>
            Mark match ended
          </Button>
        )}
        {youtubeReady && (
          <Button variant="secondary" icon={RefreshCcw} loading={busy === 'check'} onClick={checkNow}>
            Check YouTube now
          </Button>
        )}
        <p className="ml-auto self-center text-xs text-slate-500">
          {youtubeReady ? 'Status updates automatically from YouTube every minute.' : 'YouTube not connected: confirm live and end manually.'}
        </p>
      </div>

      <ConfirmDialog
        open={confirming === 'live'}
        title="Confirm match is live"
        message={`Show the live player for ${match.match_code} on the public site now? Use this only if the stream is actually live on YouTube.`}
        confirmLabel="Go live"
        loading={busy === 'live'}
        onConfirm={() => run('live', () => confirmLive(match.id), `${match.match_code} is now LIVE`)}
        onClose={() => setConfirming(null)}
      />
      <ConfirmDialog
        open={confirming === 'end'}
        title="Mark match ended"
        message={`End the live telecast for ${match.match_code}? The page will show "replay processing" until the replay is published.`}
        confirmLabel="Mark ended"
        loading={busy === 'end'}
        onConfirm={() => run('end', () => confirmEnded(match.id), `${match.match_code} marked as ended`)}
        onClose={() => setConfirming(null)}
      />
    </section>
  );
}
