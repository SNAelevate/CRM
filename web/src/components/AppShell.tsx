import clsx from 'clsx';
import { NavLink, useLocation } from 'react-router-dom';
import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard, GitBranch, Inbox, Bot, Workflow, LifeBuoy, Building2,
  FileText, BarChart3, Settings, Radio, LogOut, Search, ChevronDown, FolderOpen,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Avatar, Badge } from './ui';
import { BrandLockup } from './Brand';

const NAV = [
  { section: 'Work', items: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/pipeline', label: 'Sales pipeline', icon: GitBranch },
    { to: '/inbox', label: 'Unified inbox', icon: Inbox },
    { to: '/tickets', label: 'Service desk', icon: LifeBuoy },
  ]},
  { section: 'Intelligence', items: [
    { to: '/coach', label: 'Deal coach', icon: Bot },
    { to: '/automations', label: 'Automation studio', icon: Workflow },
    { to: '/reports', label: 'Reports', icon: BarChart3 },
  ]},
  { section: 'Records', items: [
    { to: '/accounts', label: 'Accounts', icon: Building2 },
    { to: '/orders', label: 'Quotes & orders', icon: FileText },
    { to: '/documents', label: 'Document library', icon: FolderOpen },
  ]},
  { section: 'Control', items: [
    { to: '/simulator', label: 'Channel simulator', icon: Radio },
    { to: '/settings', label: 'Settings & audit', icon: Settings },
  ]},
];

export function AppShell({ children, live }: { children: ReactNode; live: { connected: boolean; count: number } }) {
  const { user, signOut } = useAuth();
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);

  const current = NAV.flatMap((s) => s.items).find((i) => pathname.startsWith(i.to));

  return (
    <div className="flex h-full">
      {/* ── sidebar ─────────────────────────────────────────────────────── */}
      <aside className="hidden lg:flex w-[236px] shrink-0 flex-col bg-ink-900 text-ink-300">
        <div className="px-4 py-4 border-b border-white/[0.07]">
          <BrandLockup dark />
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3">
          {NAV.map((group) => (
            <div key={group.section} className="mb-4 last:mb-0">
              <div className="px-2 pb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.13em] text-ink-600">
                {group.section}
              </div>
              {group.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    clsx(
                      'group relative flex items-center gap-2.5 rounded-md px-2 py-[7px] text-[12.5px] font-medium transition-colors',
                      isActive ? 'bg-white/[0.08] text-white' : 'text-ink-400 hover:bg-white/[0.04] hover:text-ink-200',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-brand-400" /> : null}
                      <Icon size={15} strokeWidth={1.9} className={isActive ? 'text-brand-300' : ''} />
                      {label}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="border-t border-white/[0.07] px-3 py-3">
          <div className="flex items-center gap-2 text-[11px] text-ink-500">
            <span className={clsx('h-1.5 w-1.5 rounded-full', live.connected ? 'bg-good-600 live-dot' : 'bg-ink-600')} />
            {live.connected ? 'Live — channels connected' : 'Reconnecting…'}
          </div>
          <div className="mt-1 text-[10px] text-ink-600">
            Prototype · synthetic data
          </div>
        </div>
      </aside>

      {/* ── main ────────────────────────────────────────────────────────── */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="z-20 flex h-14 shrink-0 items-center gap-3 border-b border-ink-100 bg-white px-4">
          <div className="lg:hidden"><BrandLockup /></div>
          <div className="hidden lg:block min-w-0">
            <h1 className="text-[14.5px] font-semibold tracking-[-0.01em] text-ink-900">{current?.label ?? 'SMB Connect'}</h1>
          </div>

          <div className="relative ml-auto hidden md:block w-[260px]">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-300" />
            <input
              placeholder="Search enquiries, accounts, refs…"
              className="h-8 w-full rounded-md border border-ink-200 bg-ink-50 pl-8 pr-2 text-[12.5px] placeholder:text-ink-400 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/15"
            />
          </div>

          {live.count > 0 ? (
            <Badge tone="brand" dot="#1b69b5">{live.count} live events</Badge>
          ) : null}

          <div className="relative">
            <button
              onClick={() => setMenu((m) => !m)}
              className="flex items-center gap-2 rounded-md py-1 pl-1 pr-1.5 hover:bg-ink-100"
            >
              <Avatar initials={user?.initials} name={user?.name} size={26} />
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-[12px] font-medium text-ink-900">{user?.name}</div>
                <div className="text-[10.5px] text-ink-400">{user?.title}</div>
              </div>
              <ChevronDown size={13} className="text-ink-400" />
            </button>
            {menu ? (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div className="absolute right-0 z-20 mt-1 w-56 card p-1 animate-rise">
                  <div className="px-2.5 py-2 border-b border-ink-100">
                    <div className="text-[12.5px] font-medium text-ink-900">{user?.name}</div>
                    <div className="text-[11px] text-ink-400">{user?.email}</div>
                    <Badge tone="brand" className="mt-1.5">{user?.role === 'admin' ? 'Administrator' : user?.role === 'manager' ? 'Manager' : 'Export executive'}</Badge>
                  </div>
                  <button
                    onClick={() => void signOut()}
                    className="mt-1 flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-[12.5px] text-ink-600 hover:bg-ink-100"
                  >
                    <LogOut size={14} /> Sign out
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
