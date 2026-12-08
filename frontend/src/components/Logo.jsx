import { Link } from 'react-router-dom';

/** Site brand: "Bidar Sports" with the gradient BS mark (same mark as the favicon). */
export const BRAND_NAME = 'Bidar Sports';

export default function Logo({ to = '/', light = false, subtitle = 'Cricket Live & Replays' }) {
  return (
    <Link to={to} className="group flex items-center gap-2.5" aria-label={`${BRAND_NAME} home`}>
      <span className="relative grid size-9 place-items-center overflow-hidden rounded-xl bg-aurora font-display text-[13px] font-black tracking-tight text-white shadow-[0_6px_20px_-4px_rgb(139_61_255/0.7)] ring-1 ring-white/25 transition duration-300 group-hover:rotate-[-6deg] group-hover:scale-105">
        <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgb(255_255_255/0.45),transparent_60%)]" />
        <span className="relative">BS</span>
      </span>
      <span className="leading-tight">
        <span className={`block font-display text-[15px] font-extrabold tracking-tight ${light ? 'text-white' : 'text-brand-800'}`}>
          {BRAND_NAME}
        </span>
        <span className={`block text-[11px] ${light ? 'text-slate-300' : 'text-slate-500'}`}>{subtitle}</span>
      </span>
    </Link>
  );
}
