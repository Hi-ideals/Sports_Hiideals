import { useState } from 'react';
import TeamAvatar from '../TeamAvatar';
import { teamColors, thumbnailOf } from '../../utils/media';

/**
 * 16:9 artwork for a match: the YouTube thumbnail when there is a stream / replay,
 * otherwise generated art in the two teams' colours.
 */
export default function PosterArt({ match, className = '', imgClassName = '', big = false, eager = false }) {
  const thumb = thumbnailOf(match);
  const [failed, setFailed] = useState(false);

  if (thumb && !failed) {
    return (
      <img
        src={thumb}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        onError={() => setFailed(true)}
        className={`size-full object-cover ${imgClassName} ${className}`}
      />
    );
  }

  const [a1, a2] = teamColors(match.team_a);
  const [b1, b2] = teamColors(match.team_b);
  return (
    <div
      className={`relative size-full overflow-hidden ${className}`}
      style={{
        backgroundImage: `linear-gradient(115deg, ${a1} 0%, ${a2} 46%, ${b1} 54%, ${b2} 100%)`,
      }}
    >
      {/* stadium light + pitch texture */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-20%,rgb(255_255_255/0.35),transparent_55%)]" />
      <div className="absolute inset-0 opacity-20 [background-image:repeating-linear-gradient(115deg,transparent_0_22px,rgb(255_255_255/0.18)_22px_23px)]" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/20" />
      <div className={`absolute inset-0 flex items-center justify-center ${big ? 'gap-10 sm:gap-16' : 'gap-5'} ${imgClassName}`}>
        <TeamAvatar team={match.team_a} size={big ? 'size-28 sm:size-40' : 'size-16'} glow />
        <span className={`font-display font-black text-white/90 italic drop-shadow ${big ? 'text-4xl sm:text-6xl' : 'text-xl'}`}>VS</span>
        <TeamAvatar team={match.team_b} size={big ? 'size-28 sm:size-40' : 'size-16'} glow />
      </div>
    </div>
  );
}
