import { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CheckSquare,
  ChevronDown,
  FolderKanban,
  Home,
  Moon,
  Rocket,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { cn } from '../../lib/utils';
import type { NavRoute } from '../../domain/types';

const NAV_ITEMS: Array<{
  id: NavRoute;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'incidents', label: 'Incidents', icon: AlertTriangle },
  { id: 'teams', label: 'Teams', icon: Users },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar() {
  const route = useAppStore((s) => s.route);
  const setRoute = useAppStore((s) => s.setRoute);
  const mobileMenuOpen = useAppStore((s) => s.mobileMenuOpen);
  const setMobileMenuOpen = useAppStore((s) => s.setMobileMenuOpen);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const organizations = useAppStore((s) => s.organizations);
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const setActiveOrg = useAppStore((s) => s.setActiveOrg);
  const workspaces = useAppStore((s) => s.workspaces);
  const setUpgradeOpen = useAppStore((s) => s.setUpgradeOpen);

  const [orgDropdownOpen, setOrgDropdownOpen] = useState(false);

  const activeWs = workspaces[activeOrgId];
  const openIncidentCount =
    activeWs?.incidents.filter(
      (i) => i.status !== 'RESOLVED' && i.status !== 'CLOSED'
    ).length ?? 0;
  const unreadNotifCount =
    activeWs?.notifications.filter((n) => !n.read).length ?? 0;
  const activeOrg = organizations.find((o) => o.id === activeOrgId);

  const sidebarContent = (
    <div className="flex h-full w-[248px] flex-col bg-[#11152A] text-slate-300 select-none">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <button
          type="button"
          onClick={() => setRoute('dashboard')}
          className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#635BFF] rounded-lg"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#7A6FF0] to-[#5648E8] shadow-lg shadow-indigo-950/40">
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L4.5 19.5l7.5-3.8 7.5 3.8L12 2z" fill="currentColor" fillOpacity="0.22" />
              <path d="M12 2v13.7" />
            </svg>
          </span>
          <div>
            <div className="font-display text-lg font-extrabold leading-tight tracking-tight text-white">
              OpsPilot
            </div>
            <div className="text-[11px] font-medium text-slate-400">
              Enterprise Operations
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Main Nav */}
      <nav aria-label="Main Navigation" className="flex-1 overflow-y-auto px-3.5 py-2 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          const badge =
            item.id === 'incidents'
              ? openIncidentCount
              : item.id === 'notifications'
                ? unreadNotifCount
                : 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setRoute(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap',
                active
                  ? 'bg-gradient-to-r from-[#635BFF] to-[#7A6FF0] text-white shadow-md shadow-indigo-950/50'
                  : 'text-slate-300/85 hover:bg-white/[0.06] hover:text-white'
              )}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span className="flex-1 text-left">{item.label}</span>
              {badge > 0 && (
                <span
                  className={cn(
                    'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
                    active
                      ? 'bg-white/25 text-white'
                      : 'bg-rose-500 text-white'
                  )}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}

        {/* Organization Switcher */}
        <div className="mt-5 pt-4 border-t border-white/[0.08]">
          <p className="px-2 text-[11px] font-medium text-slate-400 mb-2">
            Organization
          </p>
          <div className="relative">
            <button
              type="button"
              onClick={() => setOrgDropdownOpen((v) => !v)}
              aria-expanded={orgDropdownOpen}
              aria-label="Switch organization"
              className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left text-sm font-medium text-white transition-colors hover:bg-white/[0.08]"
            >
              <Building2 className="h-4 w-4 shrink-0 text-slate-300" />
              <span className="flex-1 truncate">
                {activeOrg?.name ?? 'Select Org'}
              </span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-slate-400 transition-transform',
                  orgDropdownOpen && 'rotate-180'
                )}
              />
            </button>
            {orgDropdownOpen && (
              <div className="mt-1.5 rounded-xl border border-white/10 bg-[#191E3A] p-1 shadow-xl">
                {organizations.map((org) => (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => {
                      void setActiveOrg(org.id);
                      setOrgDropdownOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors',
                      org.id === activeOrgId
                        ? 'bg-[#635BFF]/25 text-white'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    )}
                  >
                    <span className="truncate">{org.name}</span>
                    <span className="ml-2 text-[10px] text-slate-400 shrink-0">
                      {org.plan}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Upgrade Promo Card */}
        <div className="mt-5 rounded-2xl border border-indigo-400/20 bg-gradient-to-b from-[#1B2147] to-[#131733] p-4 text-center">
          <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400/20 to-[#635BFF]/30 text-amber-300">
            <Rocket className="h-5 w-5" />
          </div>
          <p className="font-display text-sm font-bold text-white">
            Upgrade to Pro
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Unlock advanced analytics, SSO, and higher SLA limits.
          </p>
          <button
            type="button"
            onClick={() => setUpgradeOpen(true)}
            className="mt-3 w-full rounded-xl bg-gradient-to-r from-[#635BFF] to-[#7A6FF0] py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-95"
          >
            Upgrade Plan
          </button>
        </div>
      </nav>

      {/* Bottom Theme Toggle & Brand Mark */}
      <div className="border-t border-white/[0.07] px-5 py-4 flex items-center justify-between">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          className="inline-flex items-center gap-2 text-slate-400 hover:text-white transition-colors"
        >
          <Sun className={cn('h-4 w-4', theme === 'light' && 'text-amber-300')} />
          <span
            className={cn(
              'relative inline-flex h-5 w-9 items-center rounded-full transition-colors',
              theme === 'dark' ? 'bg-[#635BFF]' : 'bg-slate-600'
            )}
          >
            <span
              className={cn(
                'inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform',
                theme === 'dark' ? 'translate-x-[18px]' : 'translate-x-[3px]'
              )}
            />
          </span>
          <Moon className={cn('h-4 w-4', theme === 'dark' && 'text-indigo-300')} />
        </button>
        <span className="text-[11px] font-mono-tabular text-slate-400">
          OpsPilot
        </span>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block sticky top-0 h-screen shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
