export type Role =
  | 'SUPER_ADMIN'
  | 'ORG_ADMIN'
  | 'MANAGER'
  | 'TEAM_MEMBER'
  | 'VIEWER';

export type ProjectStatus =
  | 'PLANNING'
  | 'ACTIVE'
  | 'ON_HOLD'
  | 'COMPLETED'
  | 'CANCELLED';

export type ProjectHealth = 'ON_TRACK' | 'AT_RISK' | 'DELAYED';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';

export type IncidentStatus =
  | 'OPEN'
  | 'ACKNOWLEDGED'
  | 'INVESTIGATING'
  | 'RESOLVED'
  | 'CLOSED';

export type NotificationType =
  | 'INCIDENT'
  | 'TASK'
  | 'PROJECT'
  | 'TEAM'
  | 'SYSTEM';

export type NavRoute =
  | 'dashboard'
  | 'projects'
  | 'tasks'
  | 'incidents'
  | 'teams'
  | 'notifications'
  | 'reports'
  | 'settings';

export type TimeRange = '7D' | '30D' | '90D' | '1Y';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  industry: string;
  plan: 'Starter' | 'Pro' | 'Enterprise';
  createdAt: string;
}

export interface Department {
  id: string;
  organizationId: string;
  name: string;
  description: string;
}

export interface TeamMember {
  id: string;
  organizationId: string;
  userId?: number;
  name: string;
  email: string;
  title: string;
  role: Role;
  departmentId: string;
  avatarUrl: string;
  active: boolean;
  joinedAt: string;
}

export interface Invitation {
  id: string;
  organizationId: string;
  email: string;
  role: Role;
  departmentId: string;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED';
  invitedBy: string;
  createdAt: string;
}

export interface Project {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  status: ProjectStatus;
  health: ProjectHealth;
  priority: Priority;
  progress: number;
  ownerId: string;
  memberIds: string[];
  dueDate: string;
  iconKey: 'rocket' | 'leaf' | 'cart' | 'cap' | 'shield' | 'layers' | 'globe' | 'cpu';
  accent: 'purple' | 'green' | 'orange' | 'blue';
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface TaskAttachment {
  id: string;
  taskId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedBy: string;
  createdAt: string;
}

export interface TaskHistoryEntry {
  id: string;
  taskId: string;
  actorName: string;
  field: string;
  fromValue: string;
  toValue: string;
  createdAt: string;
}

export interface Task {
  id: string;
  organizationId: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  assigneeId: string;
  dueDate: string;
  sortOrder: number;
  comments: TaskComment[];
  attachments: TaskAttachment[];
  history: TaskHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface IncidentComment {
  id: string;
  incidentId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface IncidentHistoryEntry {
  id: string;
  incidentId: string;
  actorName: string;
  fromStatus: IncidentStatus | null;
  toStatus: IncidentStatus;
  note: string;
  createdAt: string;
}

export interface Incident {
  id: string;
  organizationId: string;
  code: string;
  title: string;
  description: string;
  category: string;
  severity: Priority;
  status: IncidentStatus;
  projectId: string;
  assigneeId: string;
  reporterId: string;
  resolutionNotes: string;
  comments: IncidentComment[];
  history: IncidentHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
}

export interface NotificationItem {
  id: string;
  organizationId: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  route: NavRoute;
  resourceId?: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  organizationId: string;
  actorName: string;
  actorAvatar: string;
  kind: 'project' | 'task' | 'incident' | 'team' | 'comment';
  summary: string;
  entityType?: string | null;
  entityId?: string | null;
  createdAt: string;
}

export interface NotificationPrefs {
  incidentAlerts: boolean;
  taskAssignments: boolean;
  projectDeadlines: boolean;
  teamUpdates: boolean;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  notificationPrefs: NotificationPrefs;
}

export interface PendingUserInvitation {
  id: string;
  organizationId: string;
  organizationName: string;
  email: string;
  role: Role;
  invitedBy: string;
  createdAt: string;
}

export interface WorkspacePayload {
  organization: Organization;
  departments: Department[];
  members: TeamMember[];
  invitations: Invitation[];
  projects: Project[];
  tasks: Task[];
  incidents: Incident[];
  notifications: NotificationItem[];
  activityLogs: ActivityLog[];
}

export interface AuthUser {
  uid: string;
  email: string;
  name: string;
  avatarUrl: string;
  role: Role;
  mode: 'demo' | 'live';
}
