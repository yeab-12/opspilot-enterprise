import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  CloudCog,
  Columns3,
  FlaskConical,
  FolderKanban,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppStore } from '../../store/useAppStore';
import { ASSET_IMAGES } from '../../data/seed';
import {
  buildOperationsSeries,
  computeDashboardKPIs,
  computeProjectHealthBreakdown,
  daysUntil,
  formatDeadlineLabel,
} from '../../domain/workflows';
import { ProjectIcon } from '../../components/ui/ProjectIcon';
import { HealthBadge, SeverityBadge } from '../../components/ui/StatusBadge';
import { Avatar } from '../../components/ui/Avatar';
import { formatRelativeTime, formatShortDate } from '../../lib/utils';
import type { NavRoute, TimeRange } from '../../domain/types';

function MiniSparkline({
  color,
  points,
  id,
}: {
  color: string;
  points: string;
  id: string;
}) {
  return (
    <svg
      viewBox="0 0 120 28"
      className="h-7 w-full mt-2 overflow-visible"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={`${points} L120,28 L0,28 Z`} fill={`url(#${id})`} />
      <path
        d={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const CAPABILITY_TILES: Array<{
  label: string;
  route: NavRoute;
  icon: typeof BarChart3;
  surface: string;
  iconColor: string;
}> = [
  {
    label: 'Analytics & Reports',
    route: 'reports',
    icon: BarChart3,
    surface: 'bg-indigo-50/90 hover:bg-indigo-100/80 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20',
    iconColor: 'text-[#635BFF] dark:text-indigo-300',
  },
  {
    label: 'Role-Based Access',
    route: 'teams',
    icon: ShieldCheck,
    surface: 'bg-emerald-50/90 hover:bg-emerald-100/80 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20',
    iconColor: 'text-emerald-600 dark:text-emerald-300',
  },
  {
    label: 'Real-Time Alerts',
    route: 'notifications',
    icon: Zap,
    surface: 'bg-sky-50/90 hover:bg-sky-100/80 dark:bg-sky-500/10 dark:hover:bg-sky-500/20',
    iconColor: 'text-sky-600 dark:text-sky-300',
  },
  {
    label: 'Drag & Drop Kanban',
    route: 'tasks',
    icon: Columns3,
    surface: 'bg-amber-50/90 hover:bg-amber-100/80 dark:bg-amber-500/10 dark:hover:bg-amber-500/20',
    iconColor: 'text-amber-600 dark:text-amber-300',
  },
  {
    label: 'Incident SLA Audit',
    route: 'incidents',
    icon: FlaskConical,
    surface: 'bg-teal-50/90 hover:bg-teal-100/80 dark:bg-teal-500/10 dark:hover:bg-teal-500/20',
    iconColor: 'text-teal-600 dark:text-teal-300',
  },
  {
    label: 'Cloud & Settings',
    route: 'settings',
    icon: CloudCog,
    surface: 'bg-violet-50/90 hover:bg-violet-100/80 dark:bg-violet-500/10 dark:hover:bg-violet-500/20',
    iconColor: 'text-violet-600 dark:text-violet-300',
  },
];

export function DashboardView() {
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const workspaces = useAppStore((s) => s.workspaces);
  const currentUser = useAppStore((s) => s.currentUser);
  const theme = useAppStore((s) => s.theme);
  const setRoute = useAppStore((s) => s.setRoute);
  const setSelectedIncidentId = useAppStore((s) => s.setSelectedIncidentId);
  const setSelectedProjectId = useAppStore((s) => s.setSelectedProjectId);
  const authMode = useAppStore((s) => s.authMode);
  const refreshLiveWorkspace = useAppStore((s) => s.refreshLiveWorkspace);
  const addToast = useAppStore((s) => s.addToast);

  const [timeRange, setTimeRange] = useState<TimeRange>('7D');
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      if (authMode === 'live') {
        await refreshLiveWorkspace();
        addToast('Dashboard refreshed', 'Latest workspace metrics loaded from PostgreSQL.', 'info');
      } else {
        addToast('Dashboard refreshed', 'Metrics recalculated from Demo Workspace.', 'info');
      }
    } finally {
      setRefreshing(false);
    }
  };

  const ws = workspaces[activeOrgId];
  const projects = ws?.projects ?? [];
  const tasks = ws?.tasks ?? [];
  const incidents = ws?.incidents ?? [];
  const members = ws?.members ?? [];
  const activityLogs = ws?.activityLogs ?? [];

  const kpis = useMemo(
    () => computeDashboardKPIs(projects, tasks, incidents, members),
    [projects, tasks, incidents, members]
  );

  const healthSlices = useMemo(
    () => computeProjectHealthBreakdown(projects),
    [projects]
  );

  const opsSeries = useMemo(
    () => buildOperationsSeries(timeRange, kpis),
    [timeRange, kpis]
  );

  const upcomingDeadlines = useMemo(() => {
    return tasks
      .filter((t) => t.status !== 'DONE')
      .slice()
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 3);
  }, [tasks]);

  const recentProjects = useMemo(
    () => projects.filter((p) => !p.archived).slice(0, 4),
    [projects]
  );

  const recentIncidents = useMemo(() => incidents.slice(0, 3), [incidents]);
  const firstName = currentUser.name.split(' ')[0] || 'there';

  const isDark = theme === 'dark';
  const gridColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(148,163,184,0.22)';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';

  const kpiCards = [
    {
      label: 'Total Projects',
      value: kpis.totalProjects,
      trend: `${kpis.averageProjectProgress}% avg`,
      up: true,
      icon: Briefcase,
      iconWrap: 'bg-blue-500 text-white shadow-blue-500/25',
      cardTint:
        'bg-white/90 dark:bg-[#141932]/90 border-blue-100 dark:border-blue-900/40',
      sparkColor: '#2563EB',
      sparkPath: 'M0,22 C18,18 28,24 46,16 C64,8 78,20 96,12 C106,8 112,14 120,10',
      sparkId: 'spk-projects',
      trendColor: 'text-emerald-600 dark:text-emerald-400',
      onClick: () => setRoute('projects'),
    },
    {
      label: 'Active Tasks',
      value: kpis.activeTasks,
      trend: `${kpis.completedTasks} done`,
      up: true,
      icon: CheckCircle2,
      iconWrap: 'bg-emerald-500 text-white shadow-emerald-500/25',
      cardTint:
        'bg-white/90 dark:bg-[#141932]/90 border-emerald-100 dark:border-emerald-900/40',
      sparkColor: '#16A34A',
      sparkPath: 'M0,23 C22,22 36,14 58,16 C74,17 88,9 104,11 C112,12 116,8 120,6',
      sparkId: 'spk-tasks',
      trendColor: 'text-emerald-600 dark:text-emerald-400',
      onClick: () => setRoute('tasks'),
    },
    {
      label: 'Open Incidents',
      value: kpis.openIncidents,
      trend: `${kpis.criticalOpenIncidents} high`,
      up: false,
      icon: AlertTriangle,
      iconWrap: 'bg-amber-500 text-white shadow-amber-500/25',
      cardTint:
        'bg-white/90 dark:bg-[#141932]/90 border-rose-100 dark:border-rose-900/40',
      sparkColor: '#EF4444',
      sparkPath: 'M0,18 C20,21 38,9 58,13 C74,16 90,22 106,15 C112,12 116,18 120,19',
      sparkId: 'spk-incidents',
      trendColor: 'text-rose-600 dark:text-rose-400',
      onClick: () => setRoute('incidents'),
    },
    {
      label: 'Team Members',
      value: kpis.teamMembers,
      trend: 'Active',
      up: true,
      icon: Users,
      iconWrap: 'bg-[#7A6FF0] text-white shadow-indigo-500/25',
      cardTint:
        'bg-white/90 dark:bg-[#141932]/90 border-violet-100 dark:border-violet-900/40',
      sparkColor: '#7A6FF0',
      sparkPath: 'M0,23 C20,19 36,16 54,19 C72,22 86,10 104,9 C112,8 116,11 120,7',
      sparkId: 'spk-team',
      trendColor: 'text-indigo-600 dark:text-indigo-400',
      onClick: () => setRoute('teams'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Panoramic Hero Banner with Integrated 4 KPI Strip */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
        {/* Skyline Background Image */}
        <img
          src={ASSET_IMAGES.heroSkyline}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-right opacity-90 dark:opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#F4F6FB]/98 via-[#F4F6FB]/72 to-transparent dark:from-[#0F1326]/98 dark:via-[#0F1326]/78 dark:to-[#0F1326]/25" />

        <div className="relative z-10 p-5 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Welcome back, {firstName}!
              </h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Here&apos;s what&apos;s happening with your organization today.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
                aria-label="Refresh dashboard metrics"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/85 px-3 py-2 text-xs font-semibold text-slate-700 backdrop-blur-sm transition-colors hover:bg-white disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <div className="hidden md:block rounded-xl bg-slate-950/60 px-3.5 py-1.5 text-right backdrop-blur-sm border border-white/15 shrink-0">
                <p className="font-display text-xs font-bold text-white leading-snug whitespace-nowrap">
                  Operate. Manage. Grow.
                </p>
                <p className="text-[11px] text-slate-200/90 whitespace-nowrap">
                  with <span className="font-semibold text-white">OpsPilot</span>
                </p>
              </div>
            </div>
          </div>

          {/* 4-Column KPI Row */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.label}
                  type="button"
                  onClick={card.onClick}
                  className={`group text-left rounded-2xl border p-4 backdrop-blur-md shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md ${card.cardTint}`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-xl shadow-md shrink-0 ${card.iconWrap}`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {card.label}
                      </p>
                      <div className="mt-0.5 flex items-baseline gap-2">
                        <span className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {card.value}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${card.trendColor}`}
                        >
                          {card.up ? (
                            <TrendingUp className="h-3 w-3" />
                          ) : (
                            <TrendingDown className="h-3 w-3" />
                          )}
                          {card.trend}
                        </span>
                      </div>
                    </div>
                  </div>
                  <MiniSparkline
                    color={card.sparkColor}
                    points={card.sparkPath}
                    id={card.sparkId}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Middle Row: Operations Chart + Project Status Donut + Upcoming Deadlines */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Operations Overview */}
        <section className="xl:col-span-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-[#635BFF]" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Operations Overview
              </h2>
            </div>
            <div
              className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80"
              role="group"
              aria-label="Chart time range"
            >
              {(['7D', '30D', '90D', '1Y'] as TimeRange[]).map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => setTimeRange(range)}
                  aria-pressed={timeRange === range}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors tabular-nums ${
                    timeRange === range
                      ? 'bg-[#635BFF] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
              Projects
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#7A6FF0]" />
              Tasks
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
              Incidents
            </span>
          </div>

          <div className="mt-3 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={opsSeries} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisTickColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: axisTickColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: isDark ? '1px solid #334155' : '1px solid #E2E8F0',
                    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                    color: isDark ? '#F8FAFC' : '#0F172A',
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="projects"
                  name="Projects"
                  stroke="#2563EB"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#2563EB' }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="tasks"
                  name="Tasks"
                  stroke="#7A6FF0"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#7A6FF0' }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="incidents"
                  name="Incidents"
                  stroke="#16A34A"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#16A34A' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Project Status Donut */}
        <section className="xl:col-span-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D] flex flex-col">
          <div className="flex items-center gap-2">
            <FolderKanban className="h-5 w-5 text-[#635BFF]" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Project Status
            </h2>
          </div>

          <div className="mt-3 flex-1 flex flex-col items-center justify-center gap-4">
            <div className="relative h-36 w-36 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={healthSlices}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={44}
                    outerRadius={64}
                    paddingAngle={3}
                    strokeWidth={0}
                  >
                    {healthSlices.map((slice) => (
                      <Cell key={slice.key} fill={slice.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      border: isDark ? '1px solid #334155' : '1px solid #E2E8F0',
                      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums leading-none">
                  {kpis.totalProjects}
                </span>
                <span className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Total
                </span>
              </div>
            </div>

            <div className="w-full space-y-2 px-1">
              {healthSlices.map((slice) => (
                <div
                  key={slice.key}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: slice.color }}
                    />
                    {slice.label}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                    {slice.percentage}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Upcoming Deadlines */}
        <section className="xl:col-span-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D] flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarDays className="h-5 w-5 text-[#635BFF] shrink-0" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white whitespace-nowrap truncate">
                Upcoming Deadlines
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setRoute('tasks')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#635BFF] hover:underline whitespace-nowrap shrink-0"
            >
              View All
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="mt-4 space-y-3.5 flex-1">
            {upcomingDeadlines.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                No pending deadlines.
              </p>
            ) : (
              upcomingDeadlines.map((task) => {
                const diff = daysUntil(task.dueDate);
                const chipClass =
                  diff <= 2
                    ? 'bg-indigo-50 text-[#635BFF] dark:bg-indigo-500/15 dark:text-indigo-300'
                    : diff <= 4
                      ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
                const markerColor =
                  task.priority === 'CRITICAL' || task.priority === 'HIGH'
                    ? 'bg-[#635BFF]'
                    : task.priority === 'MEDIUM'
                      ? 'bg-blue-500'
                      : 'bg-emerald-500';
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => setRoute('tasks')}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${markerColor}`}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {task.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          Due: {formatShortDate(task.dueDate)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 tabular-nums ${chipClass}`}
                    >
                      {formatDeadlineLabel(task.dueDate)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Bottom Row: Recent Projects + Recent Incidents + Activity Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Recent Projects */}
        <section className="xl:col-span-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FolderKanban className="h-5 w-5 text-slate-600 dark:text-slate-300" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Recent Projects
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setRoute('projects')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#635BFF] hover:underline whitespace-nowrap"
            >
              View All
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
            {recentProjects.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No projects yet. Create one in Projects.
              </p>
            ) : (
              recentProjects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    setSelectedProjectId(project.id);
                    setRoute('projects');
                  }}
                  className="flex w-full flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 text-left transition-colors hover:bg-slate-50/70 rounded-xl px-2 -mx-2 dark:hover:bg-slate-800/40"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <ProjectIcon iconKey={project.iconKey} accent={project.accent} />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {project.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {project.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0 pl-13 sm:pl-0">
                    <HealthBadge health={project.health} />
                    <div className="flex items-center gap-2.5 w-28">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            project.health === 'ON_TRACK'
                              ? 'bg-[#635BFF]'
                              : project.health === 'AT_RISK'
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                          }`}
                          style={{ width: `${project.progress}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                        {project.progress}%
                      </span>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Recent Incidents */}
        <section className="xl:col-span-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-500" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Recent Incidents
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setRoute('incidents')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#635BFF] hover:underline whitespace-nowrap"
            >
              View All
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
            {recentIncidents.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No incidents reported.
              </p>
            ) : (
              recentIncidents.map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => {
                    setSelectedIncidentId(inc.id);
                    setRoute('incidents');
                  }}
                  className="flex w-full items-center justify-between gap-3 py-3.5 text-left transition-colors hover:bg-slate-50/70 rounded-xl px-2 -mx-2 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-mono-tabular text-xs font-bold text-slate-900 dark:text-white">
                      #{inc.code}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {inc.title}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <SeverityBadge severity={inc.severity} />
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {formatRelativeTime(inc.updatedAt)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>

        {/* Activity Feed */}
        <section className="xl:col-span-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-[#635BFF]" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Activity Feed
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setRoute('notifications')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#635BFF] hover:underline whitespace-nowrap"
            >
              View All
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {activityLogs.slice(0, 4).map((item) => (
              <div key={item.id} className="flex items-start gap-3">
                <Avatar name={item.actorName} src={item.actorAvatar} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.actorName.split(' ')[0]}
                    </span>{' '}
                    {item.summary}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                    {formatRelativeTime(item.createdAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Operational Breakdown Row: Task Analytics + Incident Analytics + Team Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Task Analytics
            </h2>
            <button
              type="button"
              onClick={() => setRoute('tasks')}
              className="text-xs font-semibold text-[#635BFF] hover:underline"
            >
              Open Board
            </button>
          </div>
          <div className="space-y-3">
            {(
              [
                ['To Do', tasks.filter((t) => t.status === 'TODO').length, 'bg-slate-400'],
                ['In Progress', tasks.filter((t) => t.status === 'IN_PROGRESS').length, 'bg-blue-500'],
                ['In Review', tasks.filter((t) => t.status === 'IN_REVIEW').length, 'bg-[#635BFF]'],
                ['Done', tasks.filter((t) => t.status === 'DONE').length, 'bg-emerald-500'],
              ] as const
            ).map(([label, count, color]) => {
              const pct = tasks.length ? Math.round((count / tasks.length) * 100) : 0;
              return (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-300">{label}</span>
                    <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Incident Analytics
            </h2>
            <button
              type="button"
              onClick={() => setRoute('incidents')}
              className="text-xs font-semibold text-[#635BFF] hover:underline"
            >
              Triage Queue
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['Critical / High', incidents.filter((i) => i.severity === 'CRITICAL' || i.severity === 'HIGH').length, 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10'],
                ['Investigating', incidents.filter((i) => i.status === 'INVESTIGATING').length, 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10'],
                ['Resolved', incidents.filter((i) => i.status === 'RESOLVED' || i.status === 'CLOSED').length, 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10'],
                ['Total Logged', incidents.length, 'text-[#635BFF] dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/10'],
              ] as const
            ).map(([label, count, tone]) => (
              <div key={label} className={`rounded-xl p-3 ${tone}`}>
                <p className="text-[11px] font-medium opacity-80">{label}</p>
                <p className="mt-1 font-display text-xl font-extrabold tabular-nums">{count}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Team Performance
            </h2>
            <button
              type="button"
              onClick={() => setRoute('teams')}
              className="text-xs font-semibold text-[#635BFF] hover:underline"
            >
              View Team
            </button>
          </div>
          <div className="space-y-3">
            {members.slice(0, 4).map((m) => {
              const assigned = tasks.filter((t) => t.assigneeId === m.id);
              const done = assigned.filter((t) => t.status === 'DONE').length;
              return (
                <div key={m.id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={m.name} src={m.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {m.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {m.title}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
                    {done}/{assigned.length} done
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Footer Feature Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Core Capabilities
          </h2>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {CAPABILITY_TILES.map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => setRoute(tile.route)}
                  className={`flex flex-col items-center justify-center rounded-2xl px-2.5 py-4 text-center transition-colors ${tile.surface}`}
                >
                  <Icon className={`h-5 w-5 ${tile.iconColor}`} />
                  <span className="mt-2.5 text-xs font-semibold leading-tight text-slate-800 dark:text-slate-100">
                    {tile.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="xl:col-span-5 relative overflow-hidden rounded-2xl bg-[#16153A] p-6 text-white shadow-sm flex items-center">
          <img
            src={ASSET_IMAGES.promoBanner}
            alt="Analytics platform overview"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-right opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#16153A]/95 via-[#16153A]/78 to-transparent" />
          <div className="relative z-10 max-w-xs">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                <Trophy className="h-5 w-5" />
              </span>
              <h2 className="font-display text-lg font-extrabold tracking-tight text-white">
                Achieve More with OpsPilot
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-indigo-100/90">
              Turn project delivery, incident response, and team accountability into measurable operational growth.
            </p>
            <button
              type="button"
              onClick={() => setRoute('reports')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/25"
            >
              Explore Reports
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
