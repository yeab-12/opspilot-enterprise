import { useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { hasPermission } from '../../domain/permissions';
import { createProjectSchema } from '../../domain/schemas';
import { ProjectIcon } from '../../components/ui/ProjectIcon';
import { HealthBadge, ProjectStatusLabel } from '../../components/ui/StatusBadge';
import { Avatar } from '../../components/ui/Avatar';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatRelativeTime, formatShortDate } from '../../lib/utils';
import type {
  Priority,
  Project,
  ProjectHealth,
  ProjectStatus,
} from '../../domain/types';

const PAGE_SIZE = 6;

export function ProjectsView() {
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const workspaces = useAppStore((s) => s.workspaces);
  const currentUser = useAppStore((s) => s.currentUser);
  const createProject = useAppStore((s) => s.createProject);
  const updateProject = useAppStore((s) => s.updateProject);
  const deleteProject = useAppStore((s) => s.deleteProject);
  const selectedProjectId = useAppStore((s) => s.selectedProjectId);
  const setSelectedProjectId = useAppStore((s) => s.setSelectedProjectId);

  const ws = workspaces[activeOrgId];
  const projects = ws?.projects ?? [];
  const members = ws?.members ?? [];

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProjectStatus>('ALL');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'progress' | 'dueDate'>('updated');
  const [page, setPage] = useState(1);
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [formError, setFormError] = useState('');

  // Controlled form fields
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('ACTIVE');
  const [health, setHealth] = useState<ProjectHealth>('ON_TRACK');
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [progress, setProgress] = useState(20);
  const [ownerId, setOwnerId] = useState(members[0]?.id ?? '');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState('2027-01-20');
  const [iconKey, setIconKey] = useState<Project['iconKey']>('rocket');
  const [accent, setAccent] = useState<Project['accent']>('purple');

  const canCreate = hasPermission(currentUser.role, 'project:create');
  const canEdit = hasPermission(currentUser.role, 'project:edit');
  const canDelete = hasPermission(currentUser.role, 'project:delete');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (showArchived ? !p.archived : p.archived) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return list.slice().sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'progress') return b.progress - a.progress;
      if (sortBy === 'dueDate') return a.dueDate.localeCompare(b.dueDate);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [projects, search, statusFilter, showArchived, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedProjects = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setStatus('ACTIVE');
    setHealth('ON_TRACK');
    setPriority('MEDIUM');
    setProgress(25);
    setOwnerId(members[0]?.id ?? '');
    setMemberIds(members[0]?.id ? [members[0].id] : []);
    setDueDate('2027-01-20');
    setIconKey('rocket');
    setAccent('purple');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (project: Project) => {
    setEditing(project);
    setName(project.name);
    setDescription(project.description);
    setStatus(project.status);
    setHealth(project.health);
    setPriority(project.priority);
    setProgress(project.progress);
    setOwnerId(project.ownerId);
    setMemberIds(project.memberIds?.length ? project.memberIds : [project.ownerId]);
    setDueDate(project.dueDate);
    setIconKey(project.iconKey);
    setAccent(project.accent);
    setFormError('');
    setModalOpen(true);
  };

  const toggleProjectMember = (id: string) => {
    setMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsed = createProjectSchema.safeParse({
      name,
      description,
      status,
      health,
      priority,
      progress,
      ownerId: ownerId || members[0]?.id || '',
      dueDate,
      iconKey,
      accent,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please check form fields.');
      return;
    }
    const ok = editing
      ? await updateProject(editing.id, {
          ...parsed.data,
          memberIds: memberIds.length > 0 ? memberIds : [parsed.data.ownerId],
        })
      : await createProject(parsed.data);
    if (ok) {
      setModalOpen(false);
    }
  };

  const detailProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Projects
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track milestones, delivery health, and ownership across your organization.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#5248E5] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New Project
          </button>
        )}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects..."
            aria-label="Search projects"
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#14182D] dark:text-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
            {(['ALL', 'ACTIVE', 'PLANNING', 'ON_HOLD', 'COMPLETED'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === s
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#14182D] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {s === 'ALL' ? 'All' : s === 'ON_HOLD' ? 'On Hold' : s.charAt(0) + s.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as typeof sortBy);
              setPage(1);
            }}
            aria-label="Sort projects"
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#14182D] dark:text-slate-200"
          >
            <option value="updated">Sort: Recently Updated</option>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="progress">Sort: Progress (High–Low)</option>
            <option value="dueDate">Sort: Due Date</option>
          </select>
          <button
            type="button"
            onClick={() => {
              setShowArchived((v) => !v);
              setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              showArchived
                ? 'border-[#635BFF] bg-indigo-50 text-[#635BFF] dark:bg-indigo-500/15 dark:text-indigo-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#14182D] dark:text-slate-300'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            {showArchived ? 'Viewing Archived' : 'Archived'}
          </button>
        </div>
      </div>

      {/* Project Grid */}
      {pagedProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={showArchived ? 'No archived projects' : 'No matching projects'}
          description="Create a project or adjust your status filter to view active work."
          actionLabel={canCreate && !showArchived ? 'Create Project' : undefined}
          onAction={canCreate && !showArchived ? openCreateModal : undefined}
        />
      ) : (
        <div className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {pagedProjects.map((project) => {
            const owner = members.find((m) => m.id === project.ownerId);
            return (
              <article
                key={project.id}
                className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:border-slate-800/80 dark:bg-[#14182D]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProjectIcon iconKey={project.iconKey} accent={project.accent} />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setSelectedProjectId(project.id)}
                        className="text-left font-display text-base font-bold text-slate-900 hover:text-[#635BFF] dark:text-white dark:hover:text-indigo-300 truncate block w-full"
                      >
                        {project.name}
                      </button>
                      <ProjectStatusLabel status={project.status} />
                    </div>
                  </div>
                  <HealthBadge health={project.health} />
                </div>

                <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 line-clamp-2 flex-1">
                  {project.description}
                </p>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-500 dark:text-slate-400">
                      Progress
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {project.progress}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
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
                </div>

                <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {owner && (
                      <Avatar name={owner.name} src={owner.avatarUrl} size="xs" />
                    )}
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatShortDate(project.dueDate)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openEditModal(project)}
                        aria-label={`Edit ${project.name}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() =>
                          void updateProject(project.id, { archived: !project.archived })
                        }
                        aria-label={`${project.archived ? 'Restore' : 'Archive'} ${project.name}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(project)}
                        aria-label={`Delete ${project.name}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200/70 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <span className="tabular-nums">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} projects
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40 dark:border-slate-700 dark:bg-[#14182D]"
              >
                Previous
              </button>
              <span className="font-semibold tabular-nums">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold disabled:opacity-40 dark:border-slate-700 dark:bg-[#14182D]"
              >
                Next
              </button>
            </div>
          </div>
        )}
        </div>
      )}

      {/* Detail Drawer Modal */}
      <Modal
        open={Boolean(detailProject)}
        onClose={() => setSelectedProjectId(null)}
        title={detailProject?.name ?? 'Project Details'}
        description={detailProject?.description}
      >
        {detailProject && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Status</p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  {detailProject.status.replace('_', ' ')}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Health</p>
                <div className="mt-0.5">
                  <HealthBadge health={detailProject.health} />
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Priority</p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                  {detailProject.priority}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Deadline</p>
                <p className="mt-0.5 font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatShortDate(detailProject.dueDate)}
                </p>
              </div>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Assigned Team ({detailProject.memberIds?.length || 1})
              </h4>
              <div className="flex flex-wrap gap-2">
                {members
                  .filter((m) => (detailProject.memberIds ?? [detailProject.ownerId]).includes(m.id))
                  .map((m) => (
                    <div
                      key={m.id}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700"
                    >
                      <Avatar name={m.name} src={m.avatarUrl} size="xs" />
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {m.name}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Linked Tasks ({ws?.tasks.filter((t) => t.projectId === detailProject.id).length ?? 0})
              </h4>
              <div className="space-y-2">
                {(ws?.tasks ?? [])
                  .filter((t) => t.projectId === detailProject.id)
                  .map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700"
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {t.title}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Recent Project Activity
              </h4>
              <div className="space-y-2">
                {(ws?.activityLogs ?? [])
                  .filter(
                    (a) =>
                      a.entityId === detailProject.id ||
                      a.summary.toLowerCase().includes(detailProject.name.toLowerCase())
                  )
                  .slice(0, 5)
                  .map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60"
                    >
                      <span className="text-slate-700 dark:text-slate-300">
                        <strong className="text-slate-900 dark:text-white">{a.actorName}</strong>{' '}
                        {a.summary}
                      </span>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                        {formatRelativeTime(a.createdAt)}
                      </span>
                    </div>
                  ))}
                {(ws?.activityLogs ?? []).filter(
                  (a) =>
                    a.entityId === detailProject.id ||
                    a.summary.toLowerCase().includes(detailProject.name.toLowerCase())
                ).length === 0 && (
                  <p className="text-xs text-slate-400">No recorded activity for this project yet.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Create / Edit Project Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Project' : 'Create New Project'}
        description="Define project goals, health status, deadline, and owner."
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Project Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Enterprise SSO Rollout"
              required
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of deliverables and business scope"
              required
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                <option value="PLANNING">Planning</option>
                <option value="ACTIVE">Active</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Health
              </label>
              <select
                value={health}
                onChange={(e) => setHealth(e.target.value as ProjectHealth)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                <option value="ON_TRACK">On Track</option>
                <option value="AT_RISK">At Risk</option>
                <option value="DELAYED">Delayed</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Owner
              </label>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Progress ({progress}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                className="w-full accent-[#635BFF]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Accent Theme
              </label>
              <select
                value={accent}
                onChange={(e) => setAccent(e.target.value as Project['accent'])}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                <option value="purple">Indigo / Purple</option>
                <option value="blue">Royal Blue</option>
                <option value="green">Emerald Green</option>
                <option value="orange">Amber Orange</option>
              </select>
            </div>
          </div>
          {editing && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Project Team Members
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
                {members.map((m) => (
                  <label key={m.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={memberIds.includes(m.id)}
                      onChange={() => toggleProjectMember(m.id)}
                      className="rounded accent-[#635BFF]"
                    />
                    <span className="text-slate-700 dark:text-slate-200 truncate">{m.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#635BFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5248E5]"
            >
              {editing ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteProject(deleteTarget.id);
          setDeleteTarget(null);
        }}
        title="Delete Project"
        description={`Are you sure you want to permanently delete "${deleteTarget?.name ?? ''}" and all linked tasks? This action cannot be undone.`}
        confirmLabel="Delete Project"
      />
    </div>
  );
}
