import { create } from 'zustand';
import { INITIAL_DEMO_WORKSPACES } from '../data/seed';
import { authFetch } from '../lib/firebase';
import { canEditTask, hasPermission } from '../domain/permissions';
import { canTransitionIncident } from '../domain/workflows';
import { isAllowedAttachmentMime, isSafeHttpUrl, sanitizeFileName } from '../domain/security';
import { createId } from '../lib/utils';
import type {
  AuthUser,
  IncidentStatus,
  NavRoute,
  NotificationPrefs,
  Organization,
  PendingUserInvitation,
  Priority,
  Project,
  Role,
  Task,
  TeamMember,
  UserPreferences,
  WorkspacePayload,
} from '../domain/types';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  variant: 'success' | 'error' | 'info';
}

interface AppState {
  // Navigation & UI
  route: NavRoute;
  mobileMenuOpen: boolean;
  commandOpen: boolean;
  upgradeOpen: boolean;
  authModalOpen: boolean;
  theme: 'light' | 'dark';
  selectedIncidentId: string | null;
  selectedProjectId: string | null;
  toasts: ToastItem[];
  notificationPrefs: NotificationPrefs;

  // Auth & Workspace mode
  authMode: 'demo' | 'live';
  authLoading: boolean;
  currentUser: AuthUser;
  organizations: Array<Organization & { role: Role }>;
  pendingInvitations: PendingUserInvitation[];
  activeOrgId: string;
  workspaces: Record<string, WorkspacePayload>;
  wsConnected: boolean;

  // UI Actions
  setRoute: (route: NavRoute) => void;
  setMobileMenuOpen: (open: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  setUpgradeOpen: (open: boolean) => void;
  setAuthModalOpen: (open: boolean) => void;
  toggleTheme: () => void;
  setTheme: (theme: 'light' | 'dark') => void;
  setSelectedIncidentId: (id: string | null) => void;
  setSelectedProjectId: (id: string | null) => void;
  addToast: (title: string, message?: string, variant?: ToastItem['variant']) => void;
  removeToast: (id: string) => void;
  setNotificationPref: (key: keyof NotificationPrefs, value: boolean) => void;

  // Mode & Org Actions
  setDemoRole: (role: Role) => void;
  setActiveOrg: (orgId: string) => Promise<void>;
  setWsConnected: (connected: boolean) => void;
  hydrateLiveSession: (
    user: AuthUser,
    orgs: Array<Organization & { role: Role }>,
    pendingInvitations?: PendingUserInvitation[],
    preferences?: UserPreferences
  ) => Promise<void>;
  refreshLiveWorkspace: (orgId?: string) => Promise<void>;
  resetToDemoMode: () => void;

  // Domain Mutations (automatically routes to Cloud SQL API in live mode, memory in demo mode)
  createOrganization: (name: string, industry: string) => Promise<boolean>;
  updateOrganization: (name: string, industry: string) => Promise<boolean>;
  updateProfile: (name: string, title?: string) => Promise<boolean>;
  createDepartment: (name: string, description: string) => Promise<boolean>;
  deleteDepartment: (departmentId: string) => Promise<boolean>;
  createProject: (
    input: Omit<Project, 'id' | 'organizationId' | 'memberIds' | 'archived' | 'createdAt' | 'updatedAt'>
  ) => Promise<boolean>;
  updateProject: (id: string, patch: Partial<Project>) => Promise<boolean>;
  deleteProject: (id: string) => Promise<boolean>;
  createTask: (
    input: Omit<Task, 'id' | 'organizationId' | 'sortOrder' | 'comments' | 'attachments' | 'history' | 'createdAt' | 'updatedAt'>
  ) => Promise<boolean>;
  updateTask: (id: string, patch: Partial<Task>) => Promise<boolean>;
  deleteTask: (id: string) => Promise<boolean>;
  addTaskComment: (taskId: string, body: string) => Promise<boolean>;
  addTaskAttachment: (
    taskId: string,
    input: { fileName: string; mimeType: string; sizeBytes: number; url: string }
  ) => Promise<boolean>;
  deleteTaskAttachment: (taskId: string, attachmentId: string) => Promise<boolean>;
  createIncident: (input: {
    title: string;
    description: string;
    category: string;
    severity: Priority;
    projectId: string;
    assigneeId: string;
  }) => Promise<boolean>;
  updateIncident: (
    id: string,
    patch: {
      status?: IncidentStatus;
      severity?: Priority;
      assigneeId?: string;
      resolutionNotes?: string;
      note?: string;
    }
  ) => Promise<boolean>;
  addIncidentComment: (incidentId: string, body: string) => Promise<boolean>;
  inviteMember: (input: { email: string; role: Role; departmentId: string }) => Promise<boolean>;
  revokeInvitation: (invitationId: string) => Promise<boolean>;
  acceptInvitation: (invitationId: string) => Promise<boolean>;
  updateMember: (
    memberId: string,
    patch: Partial<Pick<TeamMember, 'role' | 'departmentId' | 'active' | 'title'>>
  ) => Promise<boolean>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const DEMO_WORKSPACES_MAP: Record<string, WorkspacePayload> = Object.fromEntries(
  INITIAL_DEMO_WORKSPACES.map((w) => [w.organization.id, w])
);

const DEMO_ORGS: Array<Organization & { role: Role }> = INITIAL_DEMO_WORKSPACES.map((w) => ({
  ...w.organization,
  role: 'SUPER_ADMIN',
}));

const DEMO_USER: AuthUser = {
  uid: 'demo-yeabsira',
  email: 'yeabsira@ethiotech.et',
  name: 'Yeabsira Getachew',
  avatarUrl: INITIAL_DEMO_WORKSPACES[0].members[0].avatarUrl,
  role: 'SUPER_ADMIN',
  mode: 'demo',
};

const DEFAULT_PREFS: NotificationPrefs = {
  incidentAlerts: true,
  taskAssignments: true,
  projectDeadlines: true,
  teamUpdates: true,
};

function getStoredTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  try {
    return window.localStorage.getItem('opspilot-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyThemeToDom(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    window.localStorage.setItem('opspilot-theme', theme);
  } catch {
    // Ignore storage errors in restricted iframes
  }
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error || fallback;
}

export const useAppStore = create<AppState>((set, get) => ({
  route: 'dashboard',
  mobileMenuOpen: false,
  commandOpen: false,
  upgradeOpen: false,
  authModalOpen: false,
  theme: getStoredTheme(),
  selectedIncidentId: null,
  selectedProjectId: null,
  toasts: [],
  notificationPrefs: { ...DEFAULT_PREFS },

  authMode: 'demo',
  authLoading: false,
  currentUser: DEMO_USER,
  organizations: DEMO_ORGS,
  pendingInvitations: [],
  activeOrgId: DEMO_ORGS[0].id,
  workspaces: structuredClone(DEMO_WORKSPACES_MAP),
  wsConnected: false,

  setRoute: (route) => set({ route, mobileMenuOpen: false }),
  setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  setUpgradeOpen: (upgradeOpen) => set({ upgradeOpen }),
  setAuthModalOpen: (authModalOpen) => set({ authModalOpen }),

  toggleTheme: () => {
    const next = get().theme === 'light' ? 'dark' : 'light';
    get().setTheme(next);
  },

  setTheme: (theme) => {
    applyThemeToDom(theme);
    set({ theme });
    if (get().authMode === 'live') {
      void authFetch('/api/v1/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ theme }),
      }).catch(() => {
        get().addToast('Theme sync failed', 'Preference applied locally only.', 'error');
      });
    }
  },

  setSelectedIncidentId: (selectedIncidentId) => set({ selectedIncidentId }),
  setSelectedProjectId: (selectedProjectId) => set({ selectedProjectId }),

  addToast: (title, message, variant = 'success') => {
    const id = createId('toast');
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { id, title, message, variant }],
    }));
    setTimeout(() => {
      get().removeToast(id);
    }, 3600);
  },

  removeToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

  setNotificationPref: (key, value) => {
    const nextPrefs = { ...get().notificationPrefs, [key]: value };
    set({ notificationPrefs: nextPrefs });
    if (get().authMode === 'live') {
      void authFetch('/api/v1/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ notificationPrefs: { [key]: value } }),
      }).then((res) => {
        if (!res.ok) {
          get().addToast('Sync warning', 'Could not save notification preference.', 'error');
        }
      });
    }
  },

  setDemoRole: (role) => {
    if (get().authMode !== 'demo') return;
    set((state) => ({
      currentUser: { ...state.currentUser, role },
      organizations: state.organizations.map((o) =>
        o.id === state.activeOrgId ? { ...o, role } : o
      ),
    }));
    get().addToast('Preview role switched', `Viewing Demo Workspace as ${role.replace('_', ' ')}`, 'info');
  },

  setWsConnected: (wsConnected) => set({ wsConnected }),

  setActiveOrg: async (orgId) => {
    set({ activeOrgId: orgId, selectedIncidentId: null, selectedProjectId: null });
    if (get().authMode === 'live') {
      set({ authLoading: true });
      await get().refreshLiveWorkspace(orgId);
      set({ authLoading: false });
    } else {
      const targetOrg = get().organizations.find((o) => o.id === orgId);
      if (targetOrg) {
        set((state) => ({ currentUser: { ...state.currentUser, role: targetOrg.role } }));
      }
    }
  },

  hydrateLiveSession: async (user, orgs, pendingInvitations = [], preferences) => {
    const firstOrgId = orgs[0]?.id ?? '';
    if (preferences?.theme) {
      applyThemeToDom(preferences.theme);
    }
    set({
      authMode: 'live',
      authLoading: true,
      currentUser: { ...user, mode: 'live', role: orgs[0]?.role ?? 'VIEWER' },
      organizations: orgs,
      pendingInvitations,
      theme: preferences?.theme ?? get().theme,
      notificationPrefs: preferences?.notificationPrefs ?? { ...DEFAULT_PREFS },
      activeOrgId: firstOrgId,
      workspaces: {},
      authModalOpen: false,
    });
    if (firstOrgId) {
      await get().refreshLiveWorkspace(firstOrgId);
    }
    set({ authLoading: false });
  },

  refreshLiveWorkspace: async (orgIdArg) => {
    const orgId = orgIdArg ?? get().activeOrgId;
    if (!orgId || get().authMode !== 'live') return;
    try {
      const res = await authFetch(`/api/v1/orgs/${encodeURIComponent(orgId)}/workspace`);
      if (!res.ok) {
        throw new Error(await readErrorMessage(res, 'Failed to load live workspace'));
      }
      const data = (await res.json()) as {
        workspace: WorkspacePayload;
        currentMember: { role: Role };
      };
      set((state) => ({
        workspaces: { ...state.workspaces, [orgId]: data.workspace },
        currentUser: { ...state.currentUser, role: data.currentMember.role },
      }));
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sync workspace';
      get().addToast('Workspace sync error', msg, 'error');
    }
  },

  resetToDemoMode: () => {
    set({
      authMode: 'demo',
      authLoading: false,
      currentUser: DEMO_USER,
      organizations: DEMO_ORGS,
      pendingInvitations: [],
      activeOrgId: DEMO_ORGS[0].id,
      workspaces: structuredClone(DEMO_WORKSPACES_MAP),
      wsConnected: false,
      selectedIncidentId: null,
      selectedProjectId: null,
    });
  },

  createOrganization: async (name, industry) => {
    const { authMode, currentUser } = get();
    if (authMode === 'live') {
      const res = await authFetch('/api/v1/organizations', {
        method: 'POST',
        body: JSON.stringify({ name, industry }),
      });
      if (!res.ok) {
        get().addToast('Creation failed', await readErrorMessage(res, 'Could not create organization.'), 'error');
        return false;
      }
      const { organization } = (await res.json()) as { organization: Organization & { role: Role } };
      set((state) => ({
        organizations: [...state.organizations, organization],
        activeOrgId: organization.id,
      }));
      await get().refreshLiveWorkspace(organization.id);
      get().addToast('Organization created', organization.name);
      return true;
    }

    const now = new Date().toISOString();
    const orgId = createId('org');
    const depId = createId('dep');
    const memId = createId('mem');
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || orgId;
    const newOrg: Organization & { role: Role } = {
      id: orgId,
      name,
      slug,
      industry,
      plan: 'Pro',
      createdAt: now,
      role: 'ORG_ADMIN',
    };
    const newWs: WorkspacePayload = {
      organization: newOrg,
      departments: [{ id: depId, organizationId: orgId, name: 'Operations', description: 'Core operations team' }],
      members: [
        {
          id: memId,
          organizationId: orgId,
          name: currentUser.name,
          email: currentUser.email,
          title: 'Organization Owner',
          role: 'ORG_ADMIN',
          departmentId: depId,
          avatarUrl: currentUser.avatarUrl,
          active: true,
          joinedAt: now,
        },
      ],
      invitations: [],
      projects: [],
      tasks: [],
      incidents: [],
      notifications: [],
      activityLogs: [
        {
          id: createId('act'),
          organizationId: orgId,
          actorName: currentUser.name,
          actorAvatar: currentUser.avatarUrl,
          kind: 'project',
          summary: `created organization "${name}"`,
          entityType: 'organization',
          entityId: orgId,
          createdAt: now,
        },
      ],
    };
    set((state) => ({
      organizations: [...state.organizations, newOrg],
      activeOrgId: orgId,
      workspaces: { ...state.workspaces, [orgId]: newWs },
    }));
    get().addToast('Organization created', name);
    return true;
  },

  updateOrganization: async (name, industry) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'org:manage')) {
      get().addToast('Permission denied', 'Only admins can update organization settings.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(`/api/v1/orgs/${encodeURIComponent(activeOrgId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ name, industry }),
      });
      if (!res.ok) {
        get().addToast('Update failed', await readErrorMessage(res, 'Could not update organization settings.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Organization updated');
      return true;
    }
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        organizations: state.organizations.map((o) =>
          o.id === activeOrgId ? { ...o, name, industry } : o
        ),
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            organization: { ...ws.organization, name, industry },
          },
        },
      };
    });
    get().addToast('Organization updated', `${name} settings saved.`);
    return true;
  },

  updateProfile: async (name, title) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (authMode === 'live') {
      const res = await authFetch('/api/v1/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, ...(title ? { title } : {}) }),
      });
      if (!res.ok) {
        get().addToast('Profile update failed', await readErrorMessage(res, 'Could not save profile.'), 'error');
        return false;
      }
      set((state) => ({ currentUser: { ...state.currentUser, name } }));
      await get().refreshLiveWorkspace();
      get().addToast('Profile updated');
      return true;
    }
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      return {
        currentUser: { ...state.currentUser, name },
        workspaces: ws
          ? {
              ...state.workspaces,
              [activeOrgId]: {
                ...ws,
                members: ws.members.map((m) =>
                  m.email === currentUser.email ? { ...m, name, ...(title ? { title } : {}) } : m
                ),
              },
            }
          : state.workspaces,
      };
    });
    get().addToast('Profile updated');
    return true;
  },

  createDepartment: async (name, description) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'team:manage_roles')) {
      get().addToast('Permission denied', 'Only admins can create departments.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(`/api/v1/orgs/${encodeURIComponent(activeOrgId)}/departments`, {
        method: 'POST',
        body: JSON.stringify({ name, description }),
      });
      if (!res.ok) {
        get().addToast('Department failed', await readErrorMessage(res, 'Could not create department.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Department created', name);
      return true;
    }
    const id = createId('dep');
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            departments: [...ws.departments, { id, organizationId: activeOrgId, name, description }],
          },
        },
      };
    });
    get().addToast('Department created', name);
    return true;
  },

  deleteDepartment: async (departmentId) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'team:manage_roles')) {
      get().addToast('Permission denied', 'Only admins can delete departments.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/departments/${encodeURIComponent(departmentId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        get().addToast('Delete failed', await readErrorMessage(res, 'Could not delete department.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Department removed');
      return true;
    }
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            departments: ws.departments.filter((d) => d.id !== departmentId),
          },
        },
      };
    });
    get().addToast('Department removed');
    return true;
  },

  createProject: async (input) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'project:create')) {
      get().addToast('Permission denied', 'Your current role cannot create projects.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(`/api/v1/orgs/${encodeURIComponent(activeOrgId)}/projects`, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        get().addToast('Could not create project', await readErrorMessage(res, 'Request failed.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Project created', input.name);
      return true;
    }
    const now = new Date().toISOString();
    const project: Project = {
      ...input,
      id: createId('prj'),
      organizationId: activeOrgId,
      memberIds: [input.ownerId],
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            projects: [project, ...ws.projects],
            activityLogs: [
              {
                id: createId('act'),
                organizationId: activeOrgId,
                actorName: currentUser.name,
                actorAvatar: currentUser.avatarUrl,
                kind: 'project',
                summary: `created project "${project.name}"`,
                entityType: 'project',
                entityId: project.id,
                createdAt: now,
              },
              ...ws.activityLogs,
            ],
            notifications: [
              {
                id: createId('ntf'),
                organizationId: activeOrgId,
                type: 'PROJECT',
                title: 'Project created',
                message: `${currentUser.name} launched ${project.name}.`,
                read: false,
                route: 'projects',
                resourceId: project.id,
                createdAt: now,
              },
              ...ws.notifications,
            ],
          },
        },
      };
    });
    get().addToast('Project created', project.name);
    return true;
  },

  updateProject: async (id, patch) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'project:edit')) {
      get().addToast('Permission denied', 'Your current role cannot edit projects.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/projects/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify(patch) }
      );
      if (!res.ok) {
        get().addToast('Update failed', await readErrorMessage(res, 'Could not update project.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Project updated');
      return true;
    }
    const now = new Date().toISOString();
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      const target = ws.projects.find((p) => p.id === id);
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            projects: ws.projects.map((p) =>
              p.id === id ? { ...p, ...patch, updatedAt: now } : p
            ),
            activityLogs: target
              ? [
                  {
                    id: createId('act'),
                    organizationId: activeOrgId,
                    actorName: currentUser.name,
                    actorAvatar: currentUser.avatarUrl,
                    kind: 'project',
                    summary: `updated project "${target.name}"`,
                    entityType: 'project',
                    entityId: id,
                    createdAt: now,
                  },
                  ...ws.activityLogs,
                ]
              : ws.activityLogs,
          },
        },
      };
    });
    get().addToast('Project updated');
    return true;
  },

  deleteProject: async (id) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'project:delete')) {
      get().addToast('Permission denied', 'Only admins can delete projects.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/projects/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        get().addToast('Delete failed', await readErrorMessage(res, 'Could not delete project.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Project deleted');
      return true;
    }
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            projects: ws.projects.filter((p) => p.id !== id),
            tasks: ws.tasks.filter((t) => t.projectId !== id),
          },
        },
      };
    });
    get().addToast('Project deleted');
    return true;
  },

  createTask: async (input) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'task:create')) {
      get().addToast('Permission denied', 'Viewers cannot create tasks.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(`/api/v1/orgs/${encodeURIComponent(activeOrgId)}/tasks`, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        get().addToast('Could not create task', await readErrorMessage(res, 'Request failed.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Task created', input.title);
      return true;
    }
    const now = new Date().toISOString();
    const taskId = createId('tsk');
    const task: Task = {
      ...input,
      id: taskId,
      organizationId: activeOrgId,
      sortOrder: 0,
      comments: [],
      attachments: [],
      history: [
        {
          id: createId('th'),
          taskId,
          actorName: currentUser.name,
          field: 'created',
          fromValue: '-',
          toValue: input.status,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            tasks: [task, ...ws.tasks],
            activityLogs: [
              {
                id: createId('act'),
                organizationId: activeOrgId,
                actorName: currentUser.name,
                actorAvatar: currentUser.avatarUrl,
                kind: 'task',
                summary: `created task "${task.title}"`,
                entityType: 'task',
                entityId: taskId,
                createdAt: now,
              },
              ...ws.activityLogs,
            ],
            notifications: [
              {
                id: createId('ntf'),
                organizationId: activeOrgId,
                type: 'TASK',
                title: 'New task created',
                message: `${task.title} added to the board.`,
                read: false,
                route: 'tasks',
                resourceId: task.id,
                createdAt: now,
              },
              ...ws.notifications,
            ],
          },
        },
      };
    });
    get().addToast('Task created', task.title);
    return true;
  },

  updateTask: async (id, patch) => {
    const { authMode, activeOrgId, currentUser, workspaces } = get();
    const ws = workspaces[activeOrgId];
    const targetTask = ws?.tasks.find((t) => t.id === id);
    const currentMember = ws?.members.find((m) => m.email === currentUser.email);
    const isAssignee = targetTask ? targetTask.assigneeId === currentMember?.id : false;

    if (!canEditTask(currentUser.role, isAssignee)) {
      get().addToast('Permission denied', 'You can only update tasks assigned to you.', 'error');
      return false;
    }

    if (authMode === 'live') {
      set((state) => {
        const currentWs = state.workspaces[activeOrgId];
        if (!currentWs) return state;
        return {
          workspaces: {
            ...state.workspaces,
            [activeOrgId]: {
              ...currentWs,
              tasks: currentWs.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
            },
          },
        };
      });
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/tasks/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify(patch) }
      );
      if (!res.ok) {
        await get().refreshLiveWorkspace();
        get().addToast('Update failed', await readErrorMessage(res, 'Could not update task.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      return true;
    }

    const now = new Date().toISOString();
    set((state) => {
      const currentWs = state.workspaces[activeOrgId];
      if (!currentWs) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...currentWs,
            tasks: currentWs.tasks.map((t) => {
              if (t.id !== id) return t;
              const newEntries = [];
              if (patch.status && patch.status !== t.status) {
                newEntries.push({
                  id: createId('th'),
                  taskId: t.id,
                  actorName: currentUser.name,
                  field: 'status',
                  fromValue: t.status,
                  toValue: patch.status,
                  createdAt: now,
                });
              }
              if (patch.priority && patch.priority !== t.priority) {
                newEntries.push({
                  id: createId('th'),
                  taskId: t.id,
                  actorName: currentUser.name,
                  field: 'priority',
                  fromValue: t.priority,
                  toValue: patch.priority,
                  createdAt: now,
                });
              }
              if (patch.assigneeId && patch.assigneeId !== t.assigneeId) {
                newEntries.push({
                  id: createId('th'),
                  taskId: t.id,
                  actorName: currentUser.name,
                  field: 'assignee',
                  fromValue: t.assigneeId,
                  toValue: patch.assigneeId,
                  createdAt: now,
                });
              }
              return {
                ...t,
                ...patch,
                history: [...newEntries, ...(t.history ?? [])],
                updatedAt: now,
              };
            }),
          },
        },
      };
    });
    return true;
  },

  deleteTask: async (id) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'task:delete')) {
      get().addToast('Permission denied', 'Only managers or admins can delete tasks.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/tasks/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        get().addToast('Delete failed', await readErrorMessage(res, 'Could not delete task.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Task deleted');
      return true;
    }
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            tasks: ws.tasks.filter((t) => t.id !== id),
          },
        },
      };
    });
    get().addToast('Task deleted');
    return true;
  },

  addTaskComment: async (taskId, body) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (currentUser.role === 'VIEWER') {
      get().addToast('Permission denied', 'Viewers cannot comment.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/tasks/${encodeURIComponent(taskId)}/comments`,
        { method: 'POST', body: JSON.stringify({ body }) }
      );
      if (!res.ok) {
        get().addToast('Comment failed', await readErrorMessage(res, 'Could not post comment.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      return true;
    }
    const now = new Date().toISOString();
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            tasks: ws.tasks.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    comments: [
                      ...t.comments,
                      {
                        id: createId('tc'),
                        taskId,
                        authorId: currentUser.uid,
                        authorName: currentUser.name,
                        body,
                        createdAt: now,
                      },
                    ],
                  }
                : t
            ),
          },
        },
      };
    });
    return true;
  },

  addTaskAttachment: async (taskId, input) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (currentUser.role === 'VIEWER') {
      get().addToast('Permission denied', 'Viewers cannot attach files.', 'error');
      return false;
    }
    if (!isAllowedAttachmentMime(input.mimeType)) {
      get().addToast('Invalid file type', 'Only documents, images, PDFs, JSON, or ZIP links are permitted.', 'error');
      return false;
    }
    if (!isSafeHttpUrl(input.url)) {
      get().addToast('Unsafe URL', 'Only http://, https://, or relative URLs are allowed.', 'error');
      return false;
    }
    const safeName = sanitizeFileName(input.fileName);
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/tasks/${encodeURIComponent(taskId)}/attachments`,
        { method: 'POST', body: JSON.stringify({ ...input, fileName: safeName }) }
      );
      if (!res.ok) {
        get().addToast('Attachment failed', await readErrorMessage(res, 'Could not add attachment.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Attachment added', safeName);
      return true;
    }
    const now = new Date().toISOString();
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            tasks: ws.tasks.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    attachments: [
                      {
                        id: createId('att'),
                        taskId,
                        fileName: safeName,
                        mimeType: input.mimeType,
                        sizeBytes: input.sizeBytes,
                        url: input.url,
                        uploadedBy: currentUser.name,
                        createdAt: now,
                      },
                      ...(t.attachments ?? []),
                    ],
                    history: [
                      {
                        id: createId('th'),
                        taskId,
                        actorName: currentUser.name,
                        field: 'attachment',
                        fromValue: '-',
                        toValue: safeName,
                        createdAt: now,
                      },
                      ...(t.history ?? []),
                    ],
                  }
                : t
            ),
          },
        },
      };
    });
    get().addToast('Attachment added', safeName);
    return true;
  },

  deleteTaskAttachment: async (taskId, attachmentId) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (currentUser.role === 'VIEWER') {
      get().addToast('Permission denied', 'Viewers cannot remove attachments.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/tasks/${encodeURIComponent(taskId)}/attachments/${encodeURIComponent(attachmentId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        get().addToast('Remove failed', await readErrorMessage(res, 'Could not remove attachment.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Attachment removed');
      return true;
    }
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            tasks: ws.tasks.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    attachments: (t.attachments ?? []).filter((a) => a.id !== attachmentId),
                  }
                : t
            ),
          },
        },
      };
    });
    get().addToast('Attachment removed');
    return true;
  },

  createIncident: async (input) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'incident:create')) {
      get().addToast('Permission denied', 'Viewers cannot report incidents.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(`/api/v1/orgs/${encodeURIComponent(activeOrgId)}/incidents`, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        get().addToast('Report failed', await readErrorMessage(res, 'Could not report incident.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Incident reported', input.title);
      return true;
    }
    const now = new Date().toISOString();
    const code = `INC-${Math.floor(1100 + Math.random() * 8800)}`;
    const id = createId('inc');
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            incidents: [
              {
                id,
                organizationId: activeOrgId,
                code,
                ...input,
                status: 'OPEN',
                reporterId: currentUser.uid,
                resolutionNotes: '',
                comments: [],
                history: [
                  {
                    id: createId('ih'),
                    incidentId: id,
                    actorName: currentUser.name,
                    fromStatus: null,
                    toStatus: 'OPEN',
                    note: 'Incident reported and logged.',
                    createdAt: now,
                  },
                ],
                createdAt: now,
                updatedAt: now,
              },
              ...ws.incidents,
            ],
            notifications: [
              {
                id: createId('ntf'),
                organizationId: activeOrgId,
                type: 'INCIDENT',
                title: `${input.severity} incident #${code}`,
                message: input.title,
                read: false,
                route: 'incidents',
                resourceId: id,
                createdAt: now,
              },
              ...ws.notifications,
            ],
            activityLogs: [
              {
                id: createId('act'),
                organizationId: activeOrgId,
                actorName: currentUser.name,
                actorAvatar: currentUser.avatarUrl,
                kind: 'incident',
                summary: `reported incident #${code} (${input.title})`,
                entityType: 'incident',
                entityId: id,
                createdAt: now,
              },
              ...ws.activityLogs,
            ],
          },
        },
      };
    });
    get().addToast('Incident reported', `#${code} logged.`);
    return true;
  },

  updateIncident: async (id, patch) => {
    const { authMode, activeOrgId, currentUser, workspaces } = get();
    const ws = workspaces[activeOrgId];
    const target = ws?.incidents.find((i) => i.id === id);
    if (!target) return false;
    if (currentUser.role === 'VIEWER') {
      get().addToast('Permission denied', 'Viewers cannot modify incidents.', 'error');
      return false;
    }

    if (patch.status && patch.status !== target.status) {
      const check = canTransitionIncident(target.status, patch.status, currentUser.role);
      if (!check.allowed) {
        get().addToast('Transition blocked', check.reason, 'error');
        return false;
      }
    }

    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/incidents/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: JSON.stringify(patch) }
      );
      if (!res.ok) {
        get().addToast('Update blocked', await readErrorMessage(res, 'Could not update incident.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Incident updated', `#${target.code}`);
      return true;
    }

    const now = new Date().toISOString();
    set((state) => {
      const currentWs = state.workspaces[activeOrgId];
      if (!currentWs) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...currentWs,
            incidents: currentWs.incidents.map((inc) => {
              if (inc.id !== id) return inc;
              const statusChanged = patch.status && patch.status !== inc.status;
              return {
                ...inc,
                status: patch.status ?? inc.status,
                severity: patch.severity ?? inc.severity,
                assigneeId: patch.assigneeId ?? inc.assigneeId,
                resolutionNotes: patch.resolutionNotes ?? inc.resolutionNotes,
                resolvedAt: patch.status === 'RESOLVED' ? now : inc.resolvedAt,
                updatedAt: now,
                history: statusChanged
                  ? [
                      ...inc.history,
                      {
                        id: createId('ih'),
                        incidentId: inc.id,
                        actorName: currentUser.name,
                        fromStatus: inc.status,
                        toStatus: patch.status!,
                        note:
                          patch.note ||
                          patch.resolutionNotes ||
                          `Status updated to ${patch.status}`,
                        createdAt: now,
                      },
                    ]
                  : inc.history,
              };
            }),
            activityLogs:
              patch.status && patch.status !== target.status
                ? [
                    {
                      id: createId('act'),
                      organizationId: activeOrgId,
                      actorName: currentUser.name,
                      actorAvatar: currentUser.avatarUrl,
                      kind: 'incident',
                      summary: `moved #${target.code} to ${patch.status}`,
                      entityType: 'incident',
                      entityId: id,
                      createdAt: now,
                    },
                    ...currentWs.activityLogs,
                  ]
                : currentWs.activityLogs,
          },
        },
      };
    });
    get().addToast('Incident updated', `#${target.code}`);
    return true;
  },

  addIncidentComment: async (incidentId, body) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (currentUser.role === 'VIEWER') {
      get().addToast('Permission denied', 'Viewers cannot comment.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/incidents/${encodeURIComponent(incidentId)}/comments`,
        { method: 'POST', body: JSON.stringify({ body }) }
      );
      if (!res.ok) {
        get().addToast('Comment failed', await readErrorMessage(res, 'Could not add comment.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      return true;
    }
    const now = new Date().toISOString();
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            incidents: ws.incidents.map((inc) =>
              inc.id === incidentId
                ? {
                    ...inc,
                    comments: [
                      ...inc.comments,
                      {
                        id: createId('ic'),
                        incidentId,
                        authorId: currentUser.uid,
                        authorName: currentUser.name,
                        body,
                        createdAt: now,
                      },
                    ],
                  }
                : inc
            ),
          },
        },
      };
    });
    return true;
  },

  inviteMember: async (input) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'team:invite')) {
      get().addToast('Permission denied', 'Only admins can invite team members.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/invitations`,
        { method: 'POST', body: JSON.stringify(input) }
      );
      if (!res.ok) {
        get().addToast('Invitation failed', await readErrorMessage(res, 'Could not send invitation.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Invitation sent', input.email);
      return true;
    }
    const now = new Date().toISOString();
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            invitations: [
              {
                id: createId('inv'),
                organizationId: activeOrgId,
                ...input,
                status: 'PENDING',
                invitedBy: currentUser.name,
                createdAt: now,
              },
              ...ws.invitations,
            ],
            activityLogs: [
              {
                id: createId('act'),
                organizationId: activeOrgId,
                actorName: currentUser.name,
                actorAvatar: currentUser.avatarUrl,
                kind: 'team',
                summary: `invited ${input.email} as ${input.role}`,
                entityType: 'team',
                createdAt: now,
              },
              ...ws.activityLogs,
            ],
          },
        },
      };
    });
    get().addToast('Invitation sent', input.email);
    return true;
  },

  revokeInvitation: async (invitationId) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'team:invite')) {
      get().addToast('Permission denied', 'Only admins can revoke invitations.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/invitations/${encodeURIComponent(invitationId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        get().addToast('Revoke failed', await readErrorMessage(res, 'Could not revoke invitation.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Invitation revoked');
      return true;
    }
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            invitations: ws.invitations.filter((inv) => inv.id !== invitationId),
          },
        },
      };
    });
    get().addToast('Invitation revoked');
    return true;
  },

  acceptInvitation: async (invitationId) => {
    if (get().authMode !== 'live') return false;
    const res = await authFetch(
      `/api/v1/invitations/${encodeURIComponent(invitationId)}/accept`,
      { method: 'POST' }
    );
    if (!res.ok) {
      get().addToast('Could not accept invite', await readErrorMessage(res, 'Request failed.'), 'error');
      return false;
    }
    const data = (await res.json()) as { organization?: Organization & { role: Role } };
    set((state) => ({
      pendingInvitations: state.pendingInvitations.filter((i) => i.id !== invitationId),
      organizations:
        data.organization && !state.organizations.some((o) => o.id === data.organization!.id)
          ? [...state.organizations, data.organization]
          : state.organizations,
    }));
    if (data.organization) {
      await get().setActiveOrg(data.organization.id);
      get().addToast('Joined organization', data.organization.name);
    }
    return true;
  },

  updateMember: async (memberId, patch) => {
    const { authMode, activeOrgId, currentUser } = get();
    if (!hasPermission(currentUser.role, 'team:manage_roles')) {
      get().addToast('Permission denied', 'Only admins can update roles or status.', 'error');
      return false;
    }
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/members/${encodeURIComponent(memberId)}`,
        { method: 'PATCH', body: JSON.stringify(patch) }
      );
      if (!res.ok) {
        get().addToast('Member update failed', await readErrorMessage(res, 'Request failed.'), 'error');
        return false;
      }
      await get().refreshLiveWorkspace();
      get().addToast('Member updated');
      return true;
    }
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            members: ws.members.map((m) =>
              m.id === memberId ? { ...m, ...patch } : m
            ),
          },
        },
      };
    });
    get().addToast('Member updated');
    return true;
  },

  markNotificationRead: async (id) => {
    const { authMode, activeOrgId } = get();
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/notifications/${encodeURIComponent(id)}/read`,
        { method: 'PATCH' }
      );
      if (!res.ok) {
        get().addToast('Sync error', 'Could not mark notification as read.', 'error');
        return;
      }
      await get().refreshLiveWorkspace();
      return;
    }
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            notifications: ws.notifications.map((n) =>
              n.id === id ? { ...n, read: true } : n
            ),
          },
        },
      };
    });
  },

  markAllNotificationsRead: async () => {
    const { authMode, activeOrgId } = get();
    if (authMode === 'live') {
      const res = await authFetch(
        `/api/v1/orgs/${encodeURIComponent(activeOrgId)}/notifications/read-all`,
        { method: 'POST' }
      );
      if (!res.ok) {
        get().addToast('Sync error', 'Could not mark notifications read.', 'error');
        return;
      }
      await get().refreshLiveWorkspace();
      get().addToast('All notifications marked read');
      return;
    }
    set((state) => {
      const ws = state.workspaces[activeOrgId];
      if (!ws) return state;
      return {
        workspaces: {
          ...state.workspaces,
          [activeOrgId]: {
            ...ws,
            notifications: ws.notifications.map((n) => ({ ...n, read: true })),
          },
        },
      };
    });
    get().addToast('All notifications marked read');
  },
}));
