import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckSquare,
  FolderKanban,
  Info,
  Users,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatRelativeTime } from '../../lib/utils';
import type { NotificationType } from '../../domain/types';

export function NotificationsView() {
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const workspaces = useAppStore((s) => s.workspaces);
  const markNotificationRead = useAppStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useAppStore((s) => s.markAllNotificationsRead);
  const setRoute = useAppStore((s) => s.setRoute);

  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | NotificationType>('ALL');
  const notifications = workspaces[activeOrgId]?.notifications ?? [];

  const filtered = notifications.filter((n) => {
    if (filter === 'UNREAD') return !n.read;
    if (filter !== 'ALL' && n.type !== filter) return false;
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  const iconFor = (type: NotificationType) => {
    switch (type) {
      case 'INCIDENT':
        return <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />;
      case 'TASK':
        return <CheckSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />;
      case 'PROJECT':
        return <FolderKanban className="h-4 w-4 text-[#635BFF] dark:text-indigo-300" />;
      case 'TEAM':
        return <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
      default:
        return <Info className="h-4 w-4 text-slate-600 dark:text-slate-300" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track incident alerts, task handoffs, and organization activity in one inbox.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#14182D] dark:text-slate-200"
          >
            <CheckCheck className="h-4 w-4 text-[#635BFF]" />
            Mark all {unreadCount} read
          </button>
        )}
      </div>

      <div className="inline-flex flex-wrap rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
        {(['ALL', 'UNREAD', 'INCIDENT', 'TASK', 'PROJECT', 'TEAM'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              filter === tab
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#14182D] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {tab === 'ALL' ? 'All' : tab.charAt(0) + tab.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications in this view"
          description="Updates from projects, tasks, and incidents will appear here automatically."
        />
      ) : (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden dark:divide-slate-800/70 dark:border-slate-800/80 dark:bg-[#14182D]">
          {filtered.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                void markNotificationRead(n.id);
                setRoute(n.route);
              }}
              className={`flex w-full items-start gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                !n.read ? 'bg-indigo-50/35 dark:bg-indigo-500/5' : ''
              }`}
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0">
                {iconFor(n.type)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {n.title}
                  </p>
                  {!n.read && (
                    <span className="h-2 w-2 rounded-full bg-[#635BFF] shrink-0" />
                  )}
                </div>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                  {n.message}
                </p>
                <p className="mt-1 text-xs text-slate-400 tabular-nums">
                  {formatRelativeTime(n.createdAt)}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
