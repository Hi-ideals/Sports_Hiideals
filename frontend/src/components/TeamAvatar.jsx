import { teamGradient } from '../utils/media';

/** Team logo, or its initials on the team's own gradient. `glow` adds a soft halo (public site). */
export default function TeamAvatar({ team, size = 'size-8', glow = false, className = '' }) {
  const ring = glow ? 'ring-2 ring-white/25 shadow-[0_8px_28px_-6px_rgb(0_0_0/0.6)]' : 'ring-1 ring-black/5';
  if (team?.logo_url) {
    return <img src={team.logo_url} alt="" className={`${size} shrink-0 rounded-full bg-white object-cover ${ring} ${className}`} />;
  }
  return (
    <span
      className={`${size} grid shrink-0 place-items-center rounded-full font-display font-extrabold tracking-tight text-white [container-type:size] ${ring} ${className}`}
      style={{ backgroundImage: teamGradient(team) }}
      aria-hidden
    >
      <span className="text-[34cqw] leading-none drop-shadow-sm">{team?.short_name?.slice(0, 3)}</span>
    </span>
  );
}
