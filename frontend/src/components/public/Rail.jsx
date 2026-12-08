import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Horizontal, swipeable carousel row with arrow buttons (OTT "rail"). */
export default function Rail({ id, title, subtitle, badge, children, action }) {
  const ref = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    update();
    const el = ref.current;
    const ro = new ResizeObserver(update);
    if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [update, children]);

  const scroll = (dir) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };

  const arrow = 'grid size-9 place-items-center rounded-full glass text-white transition hover:bg-white/20 disabled:opacity-30 disabled:hover:bg-white/5';

  return (
    <section id={id} className="scroll-mt-24 py-6">
      <div className="mx-auto flex max-w-7xl items-end justify-between gap-4 px-4 sm:px-6">
        <div>
          <h2 className="section-title">
            {title}
            {badge}
          </h2>
          {subtitle && <p className="mt-1 pl-4.5 text-sm text-slate-400">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          {action}
          <div className={`hidden gap-2 ${edges.start && edges.end ? "" : "sm:flex"}`}>
            <button type="button" className={arrow} onClick={() => scroll(-1)} disabled={edges.start} aria-label={`Scroll ${title} left`}>
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" className={arrow} onClick={() => scroll(1)} disabled={edges.end} aria-label={`Scroll ${title} right`}>
              <ChevronRight className="size-5" />
            </button>
          </div>
        </div>
      </div>
      <div className="relative mx-auto max-w-7xl">
        <div
          ref={ref}
          onScroll={update}
          className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pt-4 pb-2 sm:scroll-px-6 sm:gap-5 sm:px-6"
        >
          {children}
        </div>
        {/* edge fades */}
        <div className={`pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-ink-950 transition-opacity ${edges.start ? 'opacity-0' : ''}`} />
        <div className={`pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-ink-950 transition-opacity ${edges.end ? 'opacity-0' : ''}`} />
      </div>
    </section>
  );
}
