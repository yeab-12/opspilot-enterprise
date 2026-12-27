import { lazy, Suspense, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { onAuthStateChanged } from 'firebase/auth';
import { ChevronRight, Home } from 'lucide-react';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { CommandPalette } from './components/layout/CommandPalette';
import { UpgradeModal } from './components/layout/UpgradeModal';
import { AuthModal } from './components/auth/AuthModal';
import { ToastContainer } from './components/ui/ToastContainer';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { LoadingSkeleton } from './components/ui/LoadingSkeleton';
import { applyThemeToDom, useAppStore } from './store/useAppStore';
import { auth, authFetch } from './lib/firebase';
import { useRealtime } from './lib/useRealtime';
import type {
  NavRoute,
  Organization,
  PendingUserInvitation,
  Role,
  UserPreferences,
} from './domain/types';

const DashboardView = lazy(() =>
  import('./features/dashboard/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const ProjectsView = lazy(() =>
  import('./features/projects/ProjectsView').then((m) => ({ default: m.ProjectsView }))
);
const TasksView = lazy(() =>
  import('./features/tasks/TasksView').then((m) => ({ default: m.TasksView }))
);
const IncidentsView = lazy(() =>
  import('./features/incidents/IncidentsView').then((m) => ({ default: m.IncidentsView }))
);
const TeamsView = lazy(() =>
  import('./features/teams/TeamsView').then((m) => ({ default: m.TeamsView }))
);
const NotificationsView = lazy(() =>
  import('./features/notifications/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const ReportsView = lazy(() =>
  import('./features/reports/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const SettingsView = lazy(() =>
  import('./features/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);

const ROUTE_LABELS: Record<NavRoute, string> = {
  dashboard: 'Dashboard',
  projects: 'Projects',
  tasks: 'Tasks',
  incidents: 'Incidents',
  teams: 'Teams',
  notifications: 'Notifications',
  reports: 'Reports',
  settings: 'Settings',
};

const queryClient = new QueryClient();

function AppShell() {
  const route = useAppStore((s) => s.route);
  const setRoute = useAppStore((s) => s.setRoute);
  const theme = useAppStore((s) => s.theme);
  const authMode = useAppStore((s) => s.authMode);
  const authLoading = useAppStore((s) => s.authLoading);
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const organizations = useAppStore((s) => s.organizations);
  const pendingInvitations = useAppStore((s) => s.pendingInvitations);
  const acceptInvitation = useAppStore((s) => s.acceptInvitation);
  const hydrateLiveSession = useAppStore((s) => s.hydrateLiveSession);

  useRealtime();

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  // Restore active Firebase session seamlessly if already signed in
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || useAppStore.getState().authMode === 'live') return;
      try {
        const res = await authFetch('/api/v1/auth/sync', { method: 'POST' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          user: { uid: string; email: string; name: string; avatarUrl: string };
          organizations: Array<Organization & { role: Role }>;
          pendingInvitations?: PendingUserInvitation[];
          preferences?: UserPreferences;
        };
        await hydrateLiveSession(
          {
            uid: data.user.uid || fbUser.uid,
            email: data.user.email || fbUser.email || '',
            name: data.user.name || fbUser.displayName || 'OpsPilot User',
            avatarUrl: data.user.avatarUrl || fbUser.photoURL || '',
            role: data.organizations[0]?.role ?? 'ORG_ADMIN',
            mode: 'live',
          },
          data.organizations,
          data.pendingInvitations,
          data.preferences
        );
      } catch {
        // Stay cleanly in Demo Workspace if backend sync isn't active yet
      }
    });
    return () => unsub();
  }, [hydrateLiveSession]);

  const activeOrgName =
    organizations.find((o) => o.id === activeOrgId)?.name ?? 'Workspace';

  const renderPage = () => {
    switch (route) {
      case 'projects':
        return <ProjectsView />;
      case 'tasks':
        return <TasksView />;
      case 'incidents':
        return <IncidentsView />;
      case 'teams':
        return <TeamsView />;
      case 'notifications':
        return <NotificationsView />;
      case 'reports':
        return <ReportsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F4F6FB] text-slate-900 dark:bg-[#0B0E1E] dark:text-slate-100">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto space-y-4">
          {/* Breadcrumbs */}
          {route !== 'dashboard' && (
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"
            >
              <button
                type="button"
                onClick={() => setRoute('dashboard')}
                className="inline-flex items-center gap-1 hover:text-[#635BFF] transition-colors"
              >
                <Home className="h-3.5 w-3.5" />
                <span>{activeOrgName}</span>
              </button>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {ROUTE_LABELS[route]}
              </span>
            </nav>
          )}

          {/* Pending organization invitations banner (live mode) */}
          {authMode === 'live' && pendingInvitations.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/90 px-4 py-3 text-sm dark:border-indigo-500/30 dark:bg-indigo-500/10">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  You have {pendingInvitations.length} pending workspace invitation
                  {pendingInvitations.length > 1 ? 's' : ''}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {pendingInvitations[0].organizationName} invited you as{' '}
                  {pendingInvitations[0].role.replace('_', ' ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void acceptInvitation(pendingInvitations[0].id)}
                className="rounded-xl bg-[#635BFF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5248E8]"
              >
                Accept Invite
              </button>
            </div>
          )}

          <ErrorBoundary>
            {authLoading ? (
              <LoadingSkeleton />
            ) : (
              <Suspense fallback={<LoadingSkeleton />}>{renderPage()}</Suspense>
            )}
          </ErrorBoundary>
        </main>
      </div>
      <CommandPalette />
      <UpgradeModal />
      <AuthModal />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppShell />
    </QueryClientProvider>
  );
}
