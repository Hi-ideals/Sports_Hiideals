import { useEffect, useRef, useState } from 'react';

/** Counts up from 0 the first time it scrolls into view. */
function CountUp({ value }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let raf;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - start) / 1200);
        setShown(Math.round(value * (1 - (1 - p) ** 3)));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value]);

  return <span ref={ref}>{shown}</span>;
}

export default function StatsBand({ items }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map(({ label, value, icon: Icon, tone }, i) => (
        <div
          key={label}
          className="group relative animate-fade-up overflow-hidden rounded-2xl glass p-4 transition duration-300 hover:-translate-y-1 hover:bg-white/10 sm:p-5"
          style={{ animationDelay: `${i * 80}ms` }}
        >
          <div className={`absolute -top-10 -right-10 size-28 rounded-full opacity-40 blur-2xl transition group-hover:opacity-70 ${tone}`} />
          <Icon className="relative size-5 text-slate-300" />
          <p className="relative mt-3 font-display text-3xl font-black text-white sm:text-4xl">
            <CountUp value={value} />
          </p>
          <p className="relative text-xs font-semibold tracking-[0.18em] text-slate-400 uppercase">{label}</p>
        </div>
      ))}
    </div>
  );
}
