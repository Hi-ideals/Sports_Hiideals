import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Home, Radio, CalendarDays, Film, Users } from 'lucide-react';
import Logo from '../components/Logo';

const NAV = [
  { hash: '', label: 'Home', icon: Home },
  { hash: '#live', label: 'Live', icon: Radio },
  { hash: '#schedule', label: 'Schedule', icon: CalendarDays },
  { hash: '#replays', label: 'Replays', icon: Film },
  { hash: '#teams', label: 'Teams', icon: Users },
];

/** Dark, OTT-style shell: glass header that solidifies on scroll, footer, and an app-like bottom bar on phones. */
export default function PublicLayout() {
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);

  // Dark page behind the site too (overscroll bounce on phones), restored for the admin console.
  useEffect(() => {
    document.body.style.backgroundColor = '#05071a';
    return () => {
      document.body.style.backgroundColor = '';
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Section links (/#live …): scroll once the page has rendered; plain navigation starts at the top.
  useEffect(() => {
    if (!location.hash) {
      window.scrollTo({ top: 0 });
      return undefined;
    }
    let tries = 0;
    const t = setInterval(() => {
      const el = document.querySelector(location.hash);
      if (el || ++tries > 20) {
        clearInterval(t);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
    return () => clearInterval(t);
  }, [location.pathname, location.hash]);

  const isActive = (hash) => location.pathname === '/' && location.hash === hash;

  return (
    <div className="public-site flex flex-col">
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
          scrolled ? 'border-b border-white/10 bg-ink-950/75 shadow-[0_10px_40px_-20px_rgb(0_0_0/0.9)] backdrop-blur-xl' : 'bg-gradient-to-b from-ink-950/80 to-transparent'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
          <Logo light />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map(({ hash, label }) => (
              <Link
                key={label}
                to={`/${hash}`}
                className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${
                  isActive(hash) ? 'text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {label}
                {isActive(hash) && <span className="absolute inset-x-4 -bottom-0.5 h-0.5 rounded-full bg-aurora" />}
              </Link>
            ))}
          </nav>
          <p className="hidden font-display text-sm font-semibold text-slate-300 italic lg:block">
            One Ground. <span className="text-aurora">Every Match.</span> Every Moment.
          </p>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* phones: room at the bottom so the floating bar never covers the footer */}
      <footer className="relative mt-10 border-t border-white/10 bg-ink-950/80 pb-24 md:pb-0">
        <div className="absolute inset-x-0 top-0 h-px bg-aurora opacity-60" />
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 sm:py-12 md:grid-cols-3">
          <div>
            <Logo light />
            <p className="mt-4 max-w-xs text-sm text-slate-400">
              Every match streamed live, every replay ready to watch – right here, on any device.
            </p>
          </div>
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-slate-500 uppercase">Watch</p>
            <ul className="mt-3 space-y-2 text-sm">
              {NAV.slice(1).map(({ hash, label }) => (
                <li key={label}>
                  <Link to={`/${hash}`} className="text-slate-300 transition hover:text-white">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-display text-2xl leading-tight font-extrabold text-white">
              One Ground. Every Match.
              <br />
              <span className="text-aurora">Every Moment. Online.</span>
            </p>
          </div>
        </div>
        <p className="border-t border-white/5 py-5 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Sports Bidar · Powered by Hi Ideals Technologies Pvt Ltd · Videos are hosted and streamed by YouTube.
        </p>
      </footer>

      {/* phone bottom bar */}
      <nav
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 flex justify-around rounded-2xl border border-white/10 bg-ink-900/85 py-2 shadow-[0_10px_40px_-10px_rgb(0_0_0/0.9)] backdrop-blur-xl md:hidden"
        aria-label="Quick links"
      >
        {NAV.slice(0, 4).map(({ hash, label, icon: Icon }) => (
          <Link
            key={label}
            to={`/${hash}`}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${isActive(hash) ? 'text-white' : 'text-slate-400'}`}
          >
            <span className={`grid size-8 place-items-center rounded-xl transition ${isActive(hash) ? 'bg-aurora shadow-[0_4px_16px_-2px_rgb(139_61_255/0.7)]' : ''}`}>
              <Icon className="size-4" />
            </span>
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
