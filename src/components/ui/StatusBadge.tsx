import { cn } from '../../lib/utils';
import type {
  IncidentStatus,
  Priority,
  ProjectHealth,
  ProjectStatus,
  TaskStatus,
} from '../../domain/types';

export function HealthBadge({ health }: { health: ProjectHealth }) {
  const config: Record<ProjectHealth, { label: string; className: string }> = {
    ON_TRACK: {
      label: 'On Track',
      className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    },
    AT_RISK: {
      label: 'At Risk',
      className: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    },
    DELAYED: {
      label: 'Delayed',
      className: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    },
  };
  const item = config[health];
  return (
    <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0', item.className)}>
      {item.label}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: Priority }) {
  const config: Record<Priority, { label: string; className: string }> = {
    CRITICAL: {
      label: 'Critical',
      className: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
    },
    HIGH: {
      label: 'High',
      className: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    },
    MEDIUM: {
      label: 'Medium',
      className: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    },
    LOW: {
      label: 'Low',
      className: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    },
  };
  const item = config[severity];
  return (
    <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0', item.className)}>
      {item.label}
    </span>
  );
}

export function ProjectStatusLabel({ status }: { status: ProjectStatus }) {
  const labels: Record<ProjectStatus, string> = {
    PLANNING: 'Planning',
    ACTIVE: 'Active',
    ON_HOLD: 'On Hold',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
  };
  return <span className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">{labels[status]}</span>;
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const map: Record<TaskStatus, { label: string; cls: string }> = {
    TODO: { label: 'To Do', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
    IN_PROGRESS: { label: 'In Progress', cls: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300' },
    IN_REVIEW: { label: 'In Review', cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' },
    DONE: { label: 'Done', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  };
  return (
    <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0', map[status].cls)}>
      {map[status].label}
    </span>
  );
}

export function IncidentStatusBadge({ status }: { status: IncidentStatus }) {
  const map: Record<IncidentStatus, { label: string; cls: string }> = {
    OPEN: { label: 'Open', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
    ACKNOWLEDGED: { label: 'Acknowledged', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
    INVESTIGATING: { label: 'Investigating', cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' },
    RESOLVED: { label: 'Resolved', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
    CLOSED: { label: 'Closed', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  };
  return (
    <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0', map[status].cls)}>
      {map[status].label}
    </span>
  );
}
