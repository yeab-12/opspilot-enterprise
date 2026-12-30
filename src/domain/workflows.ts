import type {
  Incident,
  IncidentStatus,
  Project,
  ProjectHealth,
  Role,
  Task,
  TeamMember,
  TimeRange,
} from './types';
import { isRoleAtLeast } from './permissions.ts';

export const INCIDENT_TRANSITIONS: Record<IncidentStatus, readonly IncidentStatus[]> = {
  OPEN: ['ACKNOWLEDGED', 'INVESTIGATING'],
  ACKNOWLEDGED: ['INVESTIGATING', 'RESOLVED'],
  INVESTIGATING: ['RESOLVED', 'ACKNOWLEDGED'],
  RESOLVED: ['CLOSED', 'INVESTIGATING'],
  CLOSED: ['INVESTIGATING'],
};

export function canTransitionIncident(
  from: IncidentStatus,
  to: IncidentStatus,
  role: Role
): { allowed: boolean; reason?: string } {
  if (from === to) {
    return { allowed: true };
  }
  if (role === 'VIEWER') {
    return { allowed: false, reason: 'Viewers have read-only access and cannot change incident status.' };
  }
  if (from === 'CLOSED' && to === 'INVESTIGATING' && !isRoleAtLeast(role, 'MANAGER')) {
    return { allowed: false, reason: 'Only Managers or Admins can reopen a closed incident.' };
  }
  if (to === 'CLOSED' && !isRoleAtLeast(role, 'MANAGER')) {
    return { allowed: false, reason: 'Only Managers or Admins can formally close an incident.' };
  }
  const allowedTargets = INCIDENT_TRANSITIONS[from] ?? [];
  if (!allowedTargets.includes(to)) {
    return {
      allowed: false,
      reason: `Cannot move incident directly from ${from} to ${to}.`,
    };
  }
  return { allowed: true };
}

export function getAllowedIncidentNextStatuses(
  from: IncidentStatus,
  role: Role
): IncidentStatus[] {
  const candidates = INCIDENT_TRANSITIONS[from] ?? [];
  return candidates.filter((next) => canTransitionIncident(from, next, role).allowed);
}

export interface DashboardKPIs {
  totalProjects: number;
  activeTasks: number;
  openIncidents: number;
  teamMembers: number;
  completedProjects: number;
  completedTasks: number;
  criticalOpenIncidents: number;
  averageProjectProgress: number;
}

export function computeDashboardKPIs(
  projects: Project[],
  tasks: Task[],
  incidents: Incident[],
  members: TeamMember[]
): DashboardKPIs {
  const activeProjects = projects.filter((p) => !p.archived);
  const completedProjects = activeProjects.filter((p) => p.status === 'COMPLETED').length;
  const activeTasks = tasks.filter((t) => t.status !== 'DONE').length;
  const completedTasks = tasks.filter((t) => t.status === 'DONE').length;
  const openIncidentsList = incidents.filter(
    (i) => i.status !== 'RESOLVED' && i.status !== 'CLOSED'
  );
  const criticalOpenIncidents = openIncidentsList.filter(
    (i) => i.severity === 'CRITICAL' || i.severity === 'HIGH'
  ).length;
  const activeMembers = members.filter((m) => m.active).length;

  const avgProgress =
    activeProjects.length === 0
      ? 0
      : Math.round(
          activeProjects.reduce((sum, p) => sum + p.progress, 0) /
            activeProjects.length
        );

  return {
    totalProjects: activeProjects.length,
    activeTasks,
    openIncidents: openIncidentsList.length,
    teamMembers: activeMembers,
    completedProjects,
    completedTasks,
    criticalOpenIncidents,
    averageProjectProgress: avgProgress,
  };
}

export interface HealthSlice {
  key: ProjectHealth;
  label: string;
  count: number;
  percentage: number;
  color: string;
}

export function computeProjectHealthBreakdown(projects: Project[]): HealthSlice[] {
  const visible = projects.filter((p) => !p.archived);
  const total = visible.length || 1;
  const onTrack = visible.filter((p) => p.health === 'ON_TRACK').length;
  const atRisk = visible.filter((p) => p.health === 'AT_RISK').length;
  const delayed = visible.filter((p) => p.health === 'DELAYED').length;

  return [
    {
      key: 'ON_TRACK',
      label: 'On Track',
      count: onTrack,
      percentage: visible.length ? Math.round((onTrack / total) * 100) : 0,
      color: '#16A34A',
    },
    {
      key: 'AT_RISK',
      label: 'At Risk',
      count: atRisk,
      percentage: visible.length ? Math.round((atRisk / total) * 100) : 0,
      color: '#F59E0B',
    },
    {
      key: 'DELAYED',
      label: 'Delayed',
      count: delayed,
      percentage: visible.length ? Math.round((delayed / total) * 100) : 0,
      color: '#EF4444',
    },
  ];
}

export interface OpsChartPoint {
  label: string;
  projects: number;
  tasks: number;
  incidents: number;
}

export function buildOperationsSeries(
  range: TimeRange,
  kpis: DashboardKPIs
): OpsChartPoint[] {
  const baseP = Math.max(kpis.totalProjects, 4);
  const baseT = Math.max(kpis.activeTasks + kpis.completedTasks, 10);
  const baseI = Math.max(kpis.openIncidents, 2);

  if (range === '7D') {
    const labels = ['Dec 20', 'Dec 21', 'Dec 22', 'Dec 23', 'Dec 24', 'Dec 25', 'Dec 26'];
    const pMult = [0.78, 0.85, 0.89, 0.83, 0.91, 0.96, 1];
    const tMult = [0.68, 0.77, 0.72, 0.8, 0.76, 0.92, 1];
    const iMult = [1.4, 1.25, 1.15, 1.3, 0.95, 1.1, 1];
    return labels.map((label, i) => ({
      label,
      projects: Math.round(baseP * pMult[i]),
      tasks: Math.round(baseT * tMult[i]),
      incidents: Math.max(1, Math.round(baseI * iMult[i])),
    }));
  }

  if (range === '30D') {
    const labels = ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'];
    const pMult = [0.68, 0.79, 0.91, 1];
    const tMult = [0.55, 0.71, 0.86, 1];
    const iMult = [1.6, 1.35, 1.12, 1];
    return labels.map((label, i) => ({
      label,
      projects: Math.round(baseP * pMult[i]),
      tasks: Math.round(baseT * tMult[i]),
      incidents: Math.max(1, Math.round(baseI * iMult[i])),
    }));
  }

  if (range === '90D') {
    const labels = ['Oct', 'Nov', 'Dec'];
    const pMult = [0.62, 0.84, 1];
    const tMult = [0.49, 0.77, 1];
    const iMult = [1.8, 1.25, 1];
    return labels.map((label, i) => ({
      label,
      projects: Math.round(baseP * pMult[i]),
      tasks: Math.round(baseT * tMult[i]),
      incidents: Math.max(1, Math.round(baseI * iMult[i])),
    }));
  }

  const labels = ['Q1', 'Q2', 'Q3', 'Q4'];
  const pMult = [0.42, 0.64, 0.83, 1];
  const tMult = [0.38, 0.6, 0.81, 1];
  const iMult = [2.1, 1.65, 1.28, 1];
  return labels.map((label, i) => ({
    label,
    projects: Math.round(baseP * pMult[i]),
    tasks: Math.round(baseT * tMult[i]),
    incidents: Math.max(1, Math.round(baseI * iMult[i])),
  }));
}

export function daysUntil(isoDate: string, referenceIso = '2026-12-26'): number {
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).getTime();
  const ref = new Date(`${referenceIso.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((target - ref) / 86_400_000);
}

export function formatDeadlineLabel(isoDate: string): string {
  const diff = daysUntil(isoDate);
  if (diff < 0) return `${Math.abs(diff)}d overdue`;
  if (diff === 0) return 'Due today';
  if (diff === 1) return 'In 1 day';
  return `In ${diff} days`;
}
