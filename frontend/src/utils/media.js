/** Visual helpers for the public site (thumbnails, team colours, match grouping). */

/** YouTube thumbnail for a match that has a player (live or replay). hqdefault always exists. */
export const thumbnailOf = (match) => {
  const p = match?.player;
  if (!p?.youtube_video_id) return null;
  return `https://i.ytimg.com/vi/${p.youtube_video_id}/${p.mode === 'live' ? 'hqdefault_live' : 'hqdefault'}.jpg`;
};

const TEAM_GRADIENTS = [
  ['#2f6bff', '#22d3ee'],
  ['#8b3dff', '#ff3d8b'],
  ['#ff7a18', '#ffd166'],
  ['#10b981', '#06b6d4'],
  ['#ef4444', '#f97316'],
  ['#6366f1', '#a855f7'],
  ['#ec4899', '#f43f5e'],
  ['#0ea5e9', '#6366f1'],
  ['#14b8a6', '#84cc16'],
  ['#f59e0b', '#ef4444'],
];

const hash = (s = '') => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** A stable gradient pair per team, so a team always has the same colours. */
export const teamColors = (team) => TEAM_GRADIENTS[hash(team?.short_name || team?.name || '') % TEAM_GRADIENTS.length];

export const teamGradient = (team, angle = 135) => {
  const [a, b] = teamColors(team);
  return `linear-gradient(${angle}deg, ${a}, ${b})`;
};

export const COMPLETED = ['ENDED', 'REPLAY_PROCESSING', 'REPLAY_AVAILABLE'];

/** Split a tournament's matches into the rails the home page shows. */
export const groupMatches = (matches = []) => {
  const live = [];
  const upcoming = [];
  const replays = [];
  const completed = [];
  for (const m of matches) {
    if (m.match_status === 'LIVE') live.push(m);
    else if (m.match_status === 'UPCOMING') upcoming.push(m);
    else if (m.match_status === 'REPLAY_AVAILABLE') replays.push(m);
    if (COMPLETED.includes(m.match_status)) completed.push(m);
  }
  const byTime = (a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at);
  upcoming.sort(byTime);
  replays.sort((a, b) => byTime(b, a));
  completed.sort((a, b) => byTime(b, a));
  return { live, upcoming, replays, completed };
};

/** Unique teams that appear in the fixtures. */
export const teamsOf = (matches = []) => {
  const map = new Map();
  for (const m of matches) for (const t of [m.team_a, m.team_b]) if (t?.id && !map.has(t.id)) map.set(t.id, t);
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
};

/** "Today", "Tomorrow" or a short weekday date, in IST. */
export const dayLabel = (iso) => {
  const tz = 'Asia/Kolkata';
  const key = (d) => d.toLocaleDateString('en-CA', { timeZone: tz });
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(Date.now() + 86400000);
  if (key(d) === key(today)) return 'Today';
  if (key(d) === key(tomorrow)) return 'Tomorrow';
  return d.toLocaleDateString('en-IN', { timeZone: tz, weekday: 'short', day: '2-digit', month: 'short' });
};

export const timeLabel = (iso) =>
  new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
