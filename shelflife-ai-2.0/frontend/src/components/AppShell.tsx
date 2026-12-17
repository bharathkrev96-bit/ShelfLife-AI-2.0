import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Bell,
  Boxes,
  BrainCircuit,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { cx, initials } from '../lib/format';
import type { NotificationList } from '../lib/types';
import { Logo } from './Logo';

const NAV_ITEMS = [
  { label: 'Overview', to: '/app', icon: LayoutDashboard, end: true },
  { label: 'Smart Inventory', to: '/app/inventory', icon: Boxes },
  { label: 'Circular AI', to: '/app/circular', icon: BrainCircuit },
  { label: 'Recipient Match', to: '/app/matching', icon: MapPinned },
  { label: 'Approval Centre', to: '/app/approvals', icon: ShieldCheck },
  { label: 'Impact Analytics', to: '/app/impact', icon: BarChart3 },
  { label: 'Notifications', to: '/app/notifications', icon: Bell },
];

const TITLES: { match: (path: string) => boolean; eyebrow: string; title: string }[] = [
  { match: (p) => p === '/app', eyebrow: 'Command centre', title: 'Recovery overview' },
  { match: (p) => /^\/app\/inventory\/\d+/.test(p), eyebrow: 'Smart inventory', title: 'Batch intelligence' },
  { match: (p) => p.startsWith('/app/inventory'), eyebrow: 'Smart inventory', title: 'Inventory' },
  { match: (p) => p.startsWith('/app/circular'), eyebrow: 'Circular AI', title: 'Decision engine' },
  { match: (p) => p.startsWith('/app/matching'), eyebrow: 'Network', title: 'Recipient matching' },
  { match: (p) => p.startsWith('/app/approvals'), eyebrow: 'Human oversight', title: 'Approval centre' },
  { match: (p) => p.startsWith('/app/impact'), eyebrow: 'Environment', title: 'Impact analytics' },
  { match: (p) => p.startsWith('/app/notifications'), eyebrow: 'Inbox', title: 'Notification centre' },
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-forest-950 text-white">
      <div className="dark-grid pointer-events-none absolute inset-0 opacity-60" />
      <div className="pointer-events-none absolute -left-20 top-0 h-64 w-64 rounded-full bg-forest-500/20 blur-3xl" />
      <div className="relative flex items-center px-5 pb-5 pt-6">
        <Logo theme="light" to="/app" />
      </div>
      <div className="relative px-5">
        <p className="eyebrow text-lime-300/70">Workspace</p>
      </div>
      <nav className="relative mt-3 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cx(
                  'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  isActive ? 'text-forest-950' : 'text-forest-100/70 hover:bg-white/[0.06] hover:text-white',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active"
                      className="absolute inset-0 rounded-xl bg-lime-400 shadow-[0_10px_26px_-12px_rgba(183,227,107,0.8)]"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <Icon className={cx('relative h-[18px] w-[18px] shrink-0', isActive ? 'text-forest-950' : 'text-forest-200/70 group-hover:text-lime-300')} />
                  <span className="relative">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="relative mx-4 mb-4 rounded-2xl border border-white/10 bg-white/[0.05] p-3.5">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-lime-400/15 text-lime-300">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-white">Human approval enforced</p>
            <p className="mt-1 text-[11px] leading-relaxed text-forest-100/60">No donation is approved or executed automatically.</p>
          </div>
        </div>
      </div>

      <div className="relative border-t border-white/10 p-4">
        {user && (
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-700 font-display text-xs font-extrabold text-lime-300">
              {initials(user.full_name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{user.full_name}</p>
              <p className="truncate text-[11px] text-forest-100/60">{user.role_label}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg p-2 text-forest-100/60 transition hover:bg-white/10 hover:text-white"
              title="Log out"
              aria-label="Log out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function AppShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  const refreshUnread = useCallback(async () => {
    try {
      const data = await api.get<NotificationList>('/notifications');
      setUnread(data.unread_count);
    } catch {
      // The top bar badge is non-critical; pages show their own error states.
    }
  }, []);

  useEffect(() => {
    refreshUnread();
  }, [location.pathname, refreshUnread]);

  useEffect(() => {
    const handler = () => refreshUnread();
    window.addEventListener('shelflife:notifications-changed', handler);
    const interval = window.setInterval(handler, 45000);
    return () => {
      window.removeEventListener('shelflife:notifications-changed', handler);
      window.clearInterval(interval);
    };
  }, [refreshUnread]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  const meta = TITLES.find((item) => item.match(location.pathname)) ?? { eyebrow: 'ShelfLife AI', title: 'Workspace' };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[268px] lg:block">
        <SidebarContent />
      </aside>

      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-forest-950/60 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              initial={{ x: -290 }}
              animate={{ x: 0 }}
              exit={{ x: -290 }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              className="relative h-full w-[276px] max-w-[86vw] shadow-lift"
            >
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="absolute right-3 top-5 z-10 rounded-lg p-2 text-forest-100/70 hover:bg-white/10 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
              <SidebarContent onNavigate={() => setDrawerOpen(false)} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-h-screen flex-col lg:pl-[268px]">
        <header className="sticky top-0 z-30 border-b border-line/80 bg-canvas/85 backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="rounded-xl border border-line bg-white p-2 text-forest-900 shadow-sm lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <p className="hidden text-[10px] font-semibold uppercase tracking-[0.18em] text-muted sm:block">{meta.eyebrow}</p>
                <p className="truncate font-display text-sm font-bold text-forest-950">{meta.title}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <span className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 md:inline-flex">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
                Systems live
              </span>
              <NavLink
                to="/app/notifications"
                className="relative rounded-xl border border-line bg-white p-2.5 text-forest-800 shadow-sm transition hover:border-forest-300 hover:bg-forest-50"
                aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
              >
                <Bell className="h-[18px] w-[18px]" />
                {unread > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-canvas bg-lime-400 px-1 font-display text-[10px] font-extrabold text-forest-950">
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
              </NavLink>
              <div className="hidden items-center gap-2.5 sm:flex">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest-800 font-display text-[11px] font-extrabold text-lime-300">
                  {user ? initials(user.full_name) : 'SL'}
                </span>
                <div className="hidden leading-tight md:block">
                  <p className="max-w-[140px] truncate text-xs font-semibold text-forest-950">{user?.full_name}</p>
                  <p className="max-w-[140px] truncate text-[11px] text-muted">{user?.organization_name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl border border-line bg-white p-2.5 text-muted shadow-sm transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 sm:hidden"
                aria-label="Log out"
              >
                <LogOut className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1580px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
