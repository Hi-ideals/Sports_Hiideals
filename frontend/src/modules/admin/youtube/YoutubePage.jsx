import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { MonitorPlay as Youtube, Link2, Unlink, AlertTriangle, CheckCircle2, Copy } from 'lucide-react';
import PageHeader from '../../../components/ui/PageHeader';
import Button from '../../../components/ui/Button';
import EmptyState from '../../../components/ui/EmptyState';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import { PageLoader } from '../../../components/ui/Spinner';
import useAsync from '../../../hooks/useAsync';
import { useAuth } from '../../../context/AuthContext';
import { disconnectChannel, getConnectUrl, getYoutubeStatus } from './youtube.service';
import { getErrorMessage } from '../../../services/api';
import PushPanel from './PushPanel';
import { formatDateTime } from '../../../utils/format';

const CONNECTION_STYLES = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  error: 'bg-amber-50 text-amber-700 ring-amber-200',
  revoked: 'bg-rose-50 text-rose-700 ring-rose-200',
  expired: 'bg-rose-50 text-rose-700 ring-rose-200',
};

function SetupGuide({ status }) {
  const copy = (text) => navigator.clipboard?.writeText(text).then(() => toast.success('Copied'));
  return (
    <div className="card border-amber-200 bg-amber-50/60 p-5">
      <h2 className="flex items-center gap-2 font-semibold text-amber-900">
        <AlertTriangle className="size-5" /> YouTube integration is not configured yet
      </h2>
      <p className="mt-1 text-sm text-amber-900/80">
        Broadcasts and videos can still be linked to matches by ID, but they will not be checked on YouTube until this is set up.
      </p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-slate-700">
        <li>In Google Cloud Console, create a project and enable <b>YouTube Data API v3</b>.</li>
        <li>Configure the OAuth consent screen and add the admin Google account as a test user.</li>
        <li>
          Create an <b>OAuth client ID</b> of type <i>Web application</i> with this authorised redirect URI:
          <span className="mt-1 flex items-center gap-2">
            <code className="rounded bg-white px-2 py-1 text-xs ring-1 ring-slate-200">{status.redirect_uri}</code>
            <button onClick={() => copy(status.redirect_uri)} className="text-slate-500 hover:text-slate-800" aria-label="Copy redirect URI">
              <Copy className="size-4" />
            </button>
          </span>
        </li>
        <li>
          Set these in <code className="text-xs">backend/.env</code> and restart the API:{' '}
          {status.missing.map((m) => (
            <code key={m} className="mr-1 rounded bg-white px-1.5 py-0.5 text-xs ring-1 ring-amber-200">
              {m}
            </code>
          ))}
        </li>
      </ol>
    </div>
  );
}

export default function YoutubePage() {
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const { data: status, loading, error, reload } = useAsync(() => getYoutubeStatus(), []);
  const [connecting, setConnecting] = useState(false);
  const [toRemove, setToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  // Result of the Google OAuth redirect.
  useEffect(() => {
    const connected = params.get('connected');
    const err = params.get('error');
    if (!connected && !err) return;
    if (connected) toast.success(`Connected YouTube channel "${connected}"`);
    if (err) toast.error(err, { duration: 8000 });
    setParams({}, { replace: true });
  }, [params, setParams]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      window.location.assign(await getConnectUrl());
    } catch (err) {
      toast.error(getErrorMessage(err));
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setRemoving(true);
    try {
      await disconnectChannel(toRemove.id);
      toast.success('Channel disconnected');
      setToRemove(null);
      reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setRemoving(false);
    }
  };

  if (loading) return <PageLoader />;
  if (error) return <p className="text-sm text-red-600">{error}</p>;

  const connectButton = isAdmin && (
    <Button icon={Link2} onClick={handleConnect} loading={connecting} disabled={!status.configured}>
      Connect YouTube channel
    </Button>
  );

  return (
    <>
      <PageHeader
        title="YouTube"
        description="Connect the channel that streams the matches. Tokens are stored encrypted on the server only."
        actions={connectButton}
      />

      {!status.configured && <SetupGuide status={status} />}

      <div className="card mt-6">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="card-title">Connected channels</h2>
        </div>
        {status.connections.length === 0 ? (
          <EmptyState
            icon={Youtube}
            title="No channel connected"
            description={
              status.configured
                ? 'Connect the YouTube channel used for live telecasts.'
                : 'Finish the setup above, then connect the channel.'
            }
            action={status.configured && connectButton}
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {status.connections.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="grid size-10 place-items-center rounded-full bg-red-50 text-red-600">
                  <Youtube className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900">{c.youtube_channel_title}</p>
                  <p className="font-mono text-xs text-slate-500">{c.youtube_channel_id}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {c.account_email && `${c.account_email} · `}connected {formatDateTime(c.updated_at)}
                    {c.connected_by_name && ` by ${c.connected_by_name}`}
                  </p>
                  {c.last_error && <p className="mt-1 text-xs text-rose-600">{c.last_error}</p>}
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${CONNECTION_STYLES[c.status]}`}>
                  {c.status === 'active' && <CheckCircle2 className="size-3.5" />}
                  {c.status}
                </span>
                {isAdmin && (
                  <div className="flex gap-2">
                    {c.status !== 'active' && (
                      <Button size="sm" variant="secondary" onClick={handleConnect} disabled={!status.configured}>
                        Reconnect
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" icon={Unlink} onClick={() => setToRemove(c)}>
                      Disconnect
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {status.configured && <PushPanel connections={status.connections} isAdmin={isAdmin} />}

      <ConfirmDialog
        open={Boolean(toRemove)}
        title="Disconnect channel"
        message={`Disconnect "${toRemove?.youtube_channel_title}"? Live and replay detection stops for this channel until it is connected again. Linked broadcasts and videos are kept.`}
        confirmLabel="Disconnect"
        loading={removing}
        onConfirm={handleDisconnect}
        onClose={() => setToRemove(null)}
      />
    </>
  );
}
