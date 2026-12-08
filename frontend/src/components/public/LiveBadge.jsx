/** Animated LIVE badge: pulsing beacon + gradient pill with a moving sheen. */
export default function LiveBadge({ size = 'md', className = '' }) {
  const sizes = {
    sm: 'gap-1.5 px-2 py-0.5 text-[10px]',
    md: 'gap-2 px-3 py-1 text-xs',
    lg: 'gap-2.5 px-4 py-1.5 text-sm',
  };
  return (
    <span
      className={`sheen relative inline-flex items-center overflow-hidden rounded-md bg-live-gradient font-black tracking-[0.18em] text-white uppercase shadow-[0_4px_20px_-2px_rgb(255_31_75/0.75)] ${sizes[size]} ${className}`}
    >
      <span className="relative flex size-2">
        <span className="absolute inset-0 animate-live-ping rounded-full bg-white" />
        <span className="relative size-2 rounded-full bg-white" />
      </span>
      Live
    </span>
  );
}

/** Small animated equaliser bars ("now playing"). */
export function LiveBars({ className = '' }) {
  return (
    <span className={`inline-flex h-3 items-end gap-0.5 ${className}`} aria-hidden>
      {[0, 0.2, 0.4].map((d) => (
        <span key={d} className="h-full w-0.5 origin-bottom animate-eq rounded-full bg-current" style={{ animationDelay: `${d}s` }} />
      ))}
    </span>
  );
}
