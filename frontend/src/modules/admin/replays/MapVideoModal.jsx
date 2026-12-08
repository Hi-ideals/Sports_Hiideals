import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Search } from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import FormField from '../../../components/ui/FormField';
import { MatchStatusBadge } from '../../../components/ui/StatusBadge';
import { listMatches } from '../matches/match.service';
import { mapVideo } from '../videos/video.service';
import { getErrorMessage } from '../../../services/api';
import { formatDateTime } from '../../../utils/format';
import { VIDEO_TYPE_LABELS, showWarnings } from '../../../utils/youtube';

/** FR-14: pick the fixture an unmatched video belongs to. */
export default function MapVideoModal({ video, onClose, onMapped }) {
  const [search, setSearch] = useState(video?.title?.match(/[A-Z0-9]{2,20}-M\d{2,4}/i)?.[0] ?? '');
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [matchId, setMatchId] = useState(null);
  const [type, setType] = useState(video?.video_type ?? 'full_replay');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!video) return undefined;
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await listMatches({
          search: search || undefined,
          tournament_id: video.tournament_id || undefined,
          limit: 20,
        });
        if (!cancelled) setMatches(res.data);
      } catch (err) {
        if (!cancelled) toast.error(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [search, video]);

  const save = async () => {
    setSaving(true);
    try {
      const saved = await mapVideo(video.id, { match_id: matchId, video_type: type });
      toast.success(`Mapped to ${saved.match_code}${saved.is_published ? ' and published' : ''}`);
      showWarnings(saved.warnings);
      onMapped();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(video)}
      title="Map video to a match"
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={!matchId}>
            Map video
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-700">
        <span className="font-mono font-semibold">{video?.youtube_video_id}</span> {video?.title && `· ${video.title}`}
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[2fr_1fr]">
        <FormField label="Find match" htmlFor="map-search">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input
              id="map-search"
              className="input pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Match code or team name"
            />
          </div>
        </FormField>
        <FormField label="Video type" htmlFor="map-type">
          <select id="map-type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
            {Object.entries(VIDEO_TYPE_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </FormField>
      </div>
      <ul className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg ring-1 ring-slate-200">
        {loading && matches.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">Searching…</li>}
        {!loading && matches.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">No matches found.</li>}
        {matches.map((m) => (
          <li key={m.id}>
            <label className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-slate-50 ${matchId === m.id ? 'bg-brand-50' : ''}`}>
              <input type="radio" name="map-match" checked={matchId === m.id} onChange={() => setMatchId(m.id)} />
              <span className="font-mono text-xs font-semibold text-brand-700">{m.match_code}</span>
              <span className="min-w-0 flex-1 truncate text-sm">
                {m.team_a.name} <span className="text-slate-400">vs</span> {m.team_b.name}
              </span>
              <span className="hidden text-xs text-slate-500 sm:inline">{formatDateTime(m.scheduled_at)}</span>
              <MatchStatusBadge status={m.match_status} />
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-slate-500">
        After mapping, the video is checked right away and published to the match page if it passes every check. Automatic discovery will not move it to another match.
      </p>
    </Modal>
  );
}
