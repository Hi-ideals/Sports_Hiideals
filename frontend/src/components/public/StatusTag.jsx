import { CalendarClock, Flag, Hourglass, PlayCircle } from 'lucide-react';
import LiveBadge from './LiveBadge';

const STATE = {
  UPCOMING: { label: 'Upcoming', icon: CalendarClock, className: 'bg-sky-400/15 text-sky-200 ring-sky-300/30' },
  ENDED: { label: 'Match ended', icon: Flag, className: 'bg-white/10 text-slate-200 ring-white/20' },
  REPLAY_PROCESSING: { label: 'Replay soon', icon: Hourglass, className: 'bg-amber-400/15 text-amber-200 ring-amber-300/30' },
  REPLAY_AVAILABLE: { label: 'Replay', icon: PlayCircle, className: 'bg-replay-gradient text-white ring-white/20 shadow-[0_4px_18px_-4px_rgb(16_185_129/0.7)]' },
};

/** Public status tag for dark backgrounds (LIVE uses the animated badge). */
export default function StatusTag({ status, size = 'md' }) {
  if (status === 'LIVE') return <LiveBadge size={size} />;
  const s = STATE[status] || STATE.ENDED;
  const Icon = s.icon;
  const pad = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : size === 'lg' ? 'px-3.5 py-1.5 text-sm' : 'px-2.5 py-1 text-xs';
  return (
    <span className={`inline-flex items-center gap-1 rounded-md font-bold tracking-wide uppercase ring-1 backdrop-blur ${pad} ${s.className}`}>
      <Icon className={size === 'sm' ? 'size-3' : 'size-3.5'} />
      {s.label}
    </span>
  );
}
