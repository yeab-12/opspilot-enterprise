import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppStore } from '../../store/useAppStore';
import { hasPermission } from '../../domain/permissions';
import { computeDashboardKPIs } from '../../domain/workflows';
import { buildCsvDocument, downloadCsvFile } from '../../domain/csv';
import type { TimeRange } from '../../domain/types';

export function ReportsView() {
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const workspaces = useAppStore((s) => s.workspaces);
  const currentUser = useAppStore((s) => s.currentUser);
  const theme = useAppStore((s) => s.theme);
  const addToast = useAppStore((s) => s.addToast);

  const [range, setRange] = useState<TimeRange>('30D');

  const ws = workspaces[activeOrgId];
  const projects = ws?.projects.filter((p) => !p.archived) ?? [];
  const tasks = ws?.tasks ?? [];
  const incidents = ws?.incidents ?? [];
  const members = ws?.members ?? [];

  const cutoffMs = useMemo(() => {
    const days = range === '7D' ? 7 : range === '30D' ? 30 : range === '90D' ? 90 : 365;
    return Date.now() - days * 24 * 60 * 60 * 1000;
  }, [range]);

  const scopedIncidents = useMemo(
    () => incidents.filter((i) => new Date(i.createdAt).getTime() >= cutoffMs || range === '1Y'),
    [incidents, cutoffMs, range]
  );

  const kpis = useMemo(
    () => computeDashboardKPIs(projects, tasks, scopedIncidents, members),
    [projects, tasks, scopedIncidents, members]
  );

  const canExport = hasPermission(currentUser.role, 'reports:export');
  const isDark = theme === 'dark';

  const projectProgressData = useMemo(
    () =>
      projects.slice(0, 6).map((p) => ({
        name: p.name.length > 14 ? `${p.name.slice(0, 14)}…` : p.name,
        progress: p.progress,
      })),
    [projects]
  );

  const taskStatusData = useMemo(
    () => [
      { status: 'To Do', count: tasks.filter((t) => t.status === 'TODO').length },
      { status: 'In Progress', count: tasks.filter((t) => t.status === 'IN_PROGRESS').length },
      { status: 'In Review', count: tasks.filter((t) => t.status === 'IN_REVIEW').length },
      { status: 'Done', count: tasks.filter((t) => t.status === 'DONE').length },
    ],
    [tasks]
  );

  const incidentSeverityData = useMemo(
    () => [
      { severity: 'Low', count: scopedIncidents.filter((i) => i.severity === 'LOW').length },
      { severity: 'Medium', count: scopedIncidents.filter((i) => i.severity === 'MEDIUM').length },
      { severity: 'High', count: scopedIncidents.filter((i) => i.severity === 'HIGH').length },
      { severity: 'Critical', count: scopedIncidents.filter((i) => i.severity === 'CRITICAL').length },
    ],
    [scopedIncidents]
  );

  const handleExportProjectsCsv = () => {
    const csv = buildCsvDocument(
      ['Project', 'Status', 'Health', 'Priority', 'Progress (%)', 'Due Date'],
      projects.map((p) => [p.name, p.status, p.health, p.priority, p.progress, p.dueDate])
    );
    downloadCsvFile(`opspilot-${ws?.organization.slug ?? 'report'}-projects.csv`, csv);
    addToast('Projects CSV exported', 'Project performance report downloaded.');
  };

  const handleExportTasksCsv = () => {
    const csv = buildCsvDocument(
      ['Title', 'Project', 'Assignee', 'Status', 'Priority', 'Due Date'],
      tasks.map((t) => [
        t.title,
        projects.find((p) => p.id === t.projectId)?.name ?? 'General',
        members.find((m) => m.id === t.assigneeId)?.name ?? 'Unassigned',
        t.status,
        t.priority,
        t.dueDate,
      ])
    );
    downloadCsvFile(`opspilot-${ws?.organization.slug ?? 'report'}-tasks.csv`, csv);
    addToast('Tasks CSV exported', 'Task delivery report downloaded.');
  };

  const handleExportIncidentsCsv = () => {
    const csv = buildCsvDocument(
      ['Code', 'Title', 'Category', 'Severity', 'Status', 'Assignee', 'Created At'],
      scopedIncidents.map((i) => [
        i.code,
        i.title,
        i.category,
        i.severity,
        i.status,
        members.find((m) => m.id === i.assigneeId)?.name ?? 'Unassigned',
        i.createdAt,
      ])
    );
    downloadCsvFile(`opspilot-${ws?.organization.slug ?? 'report'}-incidents.csv`, csv);
    addToast('Incidents CSV exported', 'Incident SLA report downloaded.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Reports &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Executive summaries generated directly from active workspace records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
            {(['7D', '30D', '90D', '1Y'] as TimeRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  range === r
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#14182D] dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#14182D] dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
          {canExport && (
            <>
              <button
                type="button"
                onClick={handleExportProjectsCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#635BFF] px-3 py-2 text-xs font-semibold text-white hover:bg-[#5248E5]"
              >
                <Download className="h-3.5 w-3.5" />
                Projects CSV
              </button>
              <button
                type="button"
                onClick={handleExportTasksCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#14182D] dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Tasks CSV
              </button>
              <button
                type="button"
                onClick={handleExportIncidentsCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#14182D] dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Incidents CSV
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Average Project Completion
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#635BFF] tabular-nums">
            {kpis.averageProjectProgress}%
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Completed Tasks
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {kpis.completedTasks} / {tasks.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Open Incidents ({range})
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
            {kpis.openIncidents}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Team Capacity
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {kpis.teamMembers}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
            Project Progress (%)
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={projectProgressData} margin={{ left: -16, right: 8 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={isDark ? 'rgba(148,163,184,0.12)' : 'rgba(148,163,184,0.22)'}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: isDark ? '1px solid #334155' : '1px solid #E2E8F0',
                    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="progress" fill="#635BFF" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
            Task Distribution
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={taskStatusData} margin={{ left: -16, right: 8 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={isDark ? 'rgba(148,163,184,0.12)' : 'rgba(148,163,184,0.22)'}
                />
                <XAxis
                  dataKey="status"
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: isDark ? '1px solid #334155' : '1px solid #E2E8F0',
                    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" fill="#16A34A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
            Incidents by Severity
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={incidentSeverityData} margin={{ left: -16, right: 8 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={isDark ? 'rgba(148,163,184,0.12)' : 'rgba(148,163,184,0.22)'}
                />
                <XAxis
                  dataKey="severity"
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: isDark ? '1px solid #334155' : '1px solid #E2E8F0',
                    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" fill="#F97316" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Team Delivery Report */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-4">
          Team Productivity &amp; Workload
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2.5 pr-4">Member</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4 text-right">Assigned Tasks</th>
                <th className="py-2.5 px-4 text-right">Completed</th>
                <th className="py-2.5 pl-4 text-right">Incidents Owned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {members.map((m) => {
                const assigned = tasks.filter((t) => t.assigneeId === m.id);
                const done = assigned.filter((t) => t.status === 'DONE').length;
                const inc = scopedIncidents.filter((i) => i.assigneeId === m.id).length;
                return (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-white">
                      {m.name}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                      {m.role.replace('_', ' ')}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{assigned.length}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                      {done}
                    </td>
                    <td className="py-2.5 pl-4 text-right tabular-nums">{inc}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
