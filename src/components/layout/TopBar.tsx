import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  LogIn,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { Avatar } from '../ui/Avatar';
import { ROLE_LABELS, ROLE_ORDER } from '../../domain/permissions';
import { formatRelativeTime } from '../../lib/utils';
import { logOut } from '../../lib/firebase';

export function TopBar() {
  const setMobileMenuOpen = useAppStore((s) => s.setMobileMenuOpen);
  const setCommandOpen = useAppStore((s) => s.setCommandOpen);
  const setRoute = useAppStore((s) => s.setRoute);
  const setAuthModalOpen = useAppStore((s) => s.setAuthModalOpen);
  const currentUser = useAppStore((s) => s.currentUser);
  const authMode = useAppStore((s) => s.authMode);
  const setDemoRole = useAppStore((s) => s.setDemoRole);
  const resetToDemoMode = useAppStore((s) => s.resetToDemoMode);
  const addToast = useAppStore((s) => s.addToast);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const markNotificationRead = useAppStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useAppStore((s) => s.markAllNotificationsRead);

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const activeWs = workspaces[activeOrgId];
  const notifications = activeWs?.notifications ?? [];
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    document.addEventListener('mousedown', handleClick);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      window.removeEventListener('keydown', handleKey);
    };
  }, [setCommandOpen]);

  const handleSignOut = async () => {
    setProfileOpen(false);
    try {
      await logOut();
    } catch {
      // Ignore if not signed into Firebase
    }
    resetToDemoMode();
    addToast('Signed out', 'Returned to Demo Workspace preview.', 'info');
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/70 bg-white/85 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800/80 dark:bg-[#0F1326]/90">
      <div className="flex flex-1 items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
          className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 shrink-0"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Global Search Trigger */}
        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          aria-label="Search projects, tasks, or incidents"
          className="flex min-w-0 flex-1 max-w-md items-center gap-2.5 rounded-xl border border-slate-200/80 bg-[#F4F6FB] px-3 sm:px-3.5 py-2 text-sm text-slate-500 transition-colors hover:border-[#635BFF]/40 hover:bg-white dark:border-slate-700/70 dark:bg-[#171C36] dark:text-slate-400 dark:hover:bg-[#1C2242]"
        >
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <span className="flex-1 truncate text-left">
            <span className="hidden sm:inline">Search projects, tasks, or anything...</span>
            <span className="sm:hidden">Search...</span>
          </span>
          <kbd className="hidden sm:inline-flex items-center rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-[#11152A] dark:text-slate-400 shrink-0">
            Ctrl + K
          </kbd>
        </button>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Notifications Popover */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            aria-label={`Notifications, ${unreadCount} unread`}
            aria-expanded={notifOpen}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Bell className="h-[19px] w-[19px]" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#151930] overflow-hidden z-40">
              <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllNotificationsRead()}
                    className="text-xs font-semibold text-[#635BFF] hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                {notifications.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    You are all caught up.
                  </p>
                ) : (
                  notifications.slice(0, 6).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        void markNotificationRead(n.id);
                        setRoute(n.route);
                        setNotifOpen(false);
                      }}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <span
                        className={
                          n.read
                            ? 'mt-1.5 h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0'
                            : 'mt-1.5 h-2 w-2 rounded-full bg-[#635BFF] shrink-0'
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {n.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {n.message}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          {formatRelativeTime(n.createdAt)}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setRoute('notifications');
                  setNotifOpen(false);
                }}
                className="w-full border-t border-slate-200/80 py-2.5 text-center text-xs font-semibold text-[#635BFF] hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
              >
                View all notifications
              </button>
            </div>
          )}
        </div>

        {/* Account Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            aria-expanded={profileOpen}
            aria-label="Open account menu"
            className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Avatar
              name={currentUser.name}
              src={currentUser.avatarUrl}
              size="md"
            />
            <div className="hidden md:block text-left leading-tight">
              <div className="text-sm font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                {currentUser.name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {ROLE_LABELS[currentUser.role]}
                {authMode === 'demo' ? ' · Demo' : ' · Live'}
              </div>
            </div>
            <ChevronDown className="hidden md:block h-4 w-4 text-slate-400" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#151930] p-2 z-40">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {currentUser.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {currentUser.email}
                </p>
              </div>

              {authMode === 'demo' && (
                <div className="py-2 border-b border-slate-100 dark:border-slate-800">
                  <p className="px-3 pb-1 text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5" />
                    Preview Role
                  </p>
                  <div className="space-y-0.5">
                    {ROLE_ORDER.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setDemoRole(r);
                          setProfileOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                          currentUser.role === r
                            ? 'bg-indigo-50 text-[#635BFF] dark:bg-indigo-500/15 dark:text-indigo-300'
                            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{ROLE_LABELS[r]}</span>
                        {currentUser.role === r && (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setRoute('settings');
                    setProfileOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Settings className="h-4 w-4 text-slate-400" />
                  Account &amp; Settings
                </button>
                {authMode === 'demo' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthModalOpen(true);
                      setProfileOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#635BFF] hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
                  >
                    <LogIn className="h-4 w-4" />
                    Sign in with Google
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
