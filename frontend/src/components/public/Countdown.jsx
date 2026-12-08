import { useEffect, useState } from 'react';

const parts = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
};

/** Live countdown to the start of a match. `compact` = one-line chip for cards / hero. */
export default function Countdown({ to, compact = false }) {
  const target = new Date(to).getTime();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const remaining = target - now;
  if (remaining <= 0) {
    return <p className="text-sm font-semibold text-gold">Starting any moment now…</p>;
  }

  const { d, h, m, s } = parts(remaining);
  const units = [
    ['Days', d],
    ['Hrs', h],
    ['Min', m],
    ['Sec', s],
  ].filter(([label, v]) => !(label === 'Days' && v === 0));

  if (compact) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full glass px-3 py-1.5 text-xs font-semibold text-white/90 tabular-nums" role="timer">
        Starts in
        <span className="text-gold font-bold">
          {units.map(([label, v]) => `${String(v).padStart(2, '0')}${label[0].toLowerCase()}`).join(' ')}
        </span>
      </span>
    );
  }

  return (
    <div className="flex gap-2 sm:gap-3" role="timer" aria-label="Time until the match starts">
      {units.map(([label, v]) => (
        <div key={label} className="relative min-w-14 overflow-hidden rounded-xl glass px-2 py-2 text-center sm:min-w-20 sm:px-3 sm:py-2.5">
          <div className="absolute inset-x-0 top-0 h-0.5 bg-aurora" />
          <p className="font-display text-xl font-extrabold text-white tabular-nums sm:text-4xl">{String(v).padStart(2, '0')}</p>
          <p className="text-[10px] font-semibold tracking-[0.2em] text-slate-400 uppercase">{label}</p>
        </div>
      ))}
    </div>
  );
}
