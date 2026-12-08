import { Suspense, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Trophy, CalendarDays, Users, LogOut, Menu, X, ExternalLink, MonitorPlay, Film, Activity, ScrollText, ChevronRight,
} from 'lucide-react';
import Logo from '../components/Logo';
import { PageLoader } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';

const SECTIONS = [
  { title: 'Overview', items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true }] },
  {
    title: 'Manage',
    items: [
      { to: '/admin/tournaments', label: 'Tournaments', icon: Trophy },
      { to: '/admin/matches', label: 'Fixtures', icon: CalendarDays },
      { to: '/admin/replays', label: 'Replays', icon: Film },
    ],
  },
  {
    title: 'Platform',
    items: [
      { to: '/admin/youtube', label: 'YouTube', icon: MonitorPlay },
      { to: '/admin/monitoring', label: 'Monitoring', icon: Activity },
    ],
  },
  {
    title: 'Administration',
    adminOnly: true,
    items: [
      { to: '/admin/users', label: 'Users', icon: Users },
      { to: '/admin/audit', label: 'Audit log', icon: ScrollText },
    ],
  },
];

const ALL_ITEMS = SECTIONS.flatMap((s) => s.items);

/** Current page name for the top bar breadcrumb. */
const pageOf = (pathname) =>
  [...ALL_ITEMS].sort((a, b) => b.to.length - a.to.length).find((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to)));

const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'A';

export default function AdminLayout() {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const page = pageOf(pathname);
  const isDetail = page && pathname !== page.to;

  const handleLogout = () => {
    logout();
    navigate('/admin/login', { replace: true });
  };

  const sidebar = (
    <nav className="relative flex h-full flex-col overflow-hidden bg-ink-900 text-slate-300">
      <div className="pointer-events-none absolute -top-32 -left-24 size-80 rounded-full bg-glow-violet/30 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 -bottom-32 size-80 rounded-full bg-glow-blue/25 blur-3xl" />
      <div className="pointer-events-none absolute top-1/2 -right-32 size-64 rounded-full bg-glow-pink/10 blur-3xl" />

      <div className="relative flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Logo to="/admin" light subtitle="Admin Console" />
        <button className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="size-5" />
        </button>
      </div>

      <div className="no-scrollbar relative flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {SECTIONS.filter((s) => !s.adminOnly || isAdmin).map((section) => (
          <div key={section.title}>
            <p className="mb-2 px-3 text-[10px] font-bold tracking-[0.22em] text-slate-500 uppercase">{section.title}</p>
            <ul className="space-y-1">
              {section.items.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-sm font-semibold transition duration-200 ${
                        isActive
                          ? 'bg-aurora text-white shadow-[0_8px_24px_-8px_rgb(139_61_255/0.9)]'
                          : 'text-slate-300 hover:translate-x-1 hover:bg-white/[0.06] hover:text-white'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={`grid size-8 place-items-center rounded-lg transition ${
                            isActive ? 'bg-white/20' : 'bg-white/5 group-hover:bg-white/10'
                          }`}
                        >
                          <Icon className="size-4" />
                        </span>
                        {label}
                        {isActive && <ChevronRight className="ml-auto size-4 opacity-80" />}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="relative space-y-2 border-t border-white/10 p-3">
        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
        >
          <span className="grid size-8 place-items-center rounded-lg bg-white/5">
            <ExternalLink className="size-4" />
          </span>
          View public site
        </a>
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.06] p-2.5 ring-1 ring-white/10">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-aurora font-display text-sm font-bold text-white">{initials(user?.name)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
            <p className="text-xs text-slate-400 capitalize">{user?.role}</p>
          </div>
          <button onClick={handleLogout} className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white" aria-label="Logout" title="Logout">
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </nav>
  );

  return (
    <div className="admin-ui min-h-screen lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">{sidebar}</aside>

      {/* Mobile sidebar */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-slate-950/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-64 animate-fade-in">{sidebar}</aside>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/70 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
        <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
          <Menu className="size-5" />
        </button>

        <nav className="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb">
          <span className="hidden font-medium text-slate-400 sm:inline">Admin</span>
          {page && (
            <>
              <ChevronRight className="hidden size-4 text-slate-300 sm:inline" />
              {isDetail ? (
                <NavLink to={page.to} className="font-medium text-slate-500 hover:text-glow-violet">
                  {page.label}
                </NavLink>
              ) : (
                <span className="truncate font-semibold text-slate-900">{page.label}</span>
              )}
              {isDetail && (
                <>
                  <ChevronRight className="size-4 text-slate-300" />
                  <span className="font-semibold text-slate-900">Details</span>
                </>
              )}
            </>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 ring-1 ring-slate-200 md:flex">
            <CalendarDays className="size-3.5 text-glow-violet" />
            {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
          </span>
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:text-glow-violet hover:ring-glow-violet/40 sm:flex"
          >
            <ExternalLink className="size-3.5" /> Public site
          </a>
          <div className="flex items-center gap-2.5 rounded-full bg-white py-1 pr-1 pl-3 ring-1 ring-slate-200">
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-sm font-semibold text-slate-900">{user?.name}</p>
              <p className="text-[11px] text-slate-500 capitalize">{user?.role}</p>
            </div>
            <span className="grid size-8 place-items-center rounded-full bg-aurora font-display text-xs font-bold text-white">{initials(user?.name)}</span>
          </div>
          <button
            onClick={handleLogout}
            className="grid size-9 place-items-center rounded-full bg-white text-slate-500 ring-1 ring-slate-200 transition hover:bg-rose-50 hover:text-rose-600 hover:ring-rose-200"
            aria-label="Logout"
            title="Logout"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
