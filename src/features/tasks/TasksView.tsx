import { useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import {
  CalendarDays,
  Clock,
  Columns3,
  ExternalLink,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { canEditTask, hasPermission } from '../../domain/permissions';
import { createTaskSchema } from '../../domain/schemas';
import { isSafeHttpUrl } from '../../domain/security';
import { SeverityBadge, TaskStatusBadge } from '../../components/ui/StatusBadge';
import { Avatar } from '../../components/ui/Avatar';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatRelativeTime, formatShortDate } from '../../lib/utils';
import type { Priority, Task, TaskStatus } from '../../domain/types';

const COLUMNS: Array<{ id: TaskStatus; label: string; dot: string }> = [
  { id: 'TODO', label: 'To Do', dot: 'bg-slate-400' },
  { id: 'IN_PROGRESS', label: 'In Progress', dot: 'bg-blue-500' },
  { id: 'IN_REVIEW', label: 'In Review', dot: 'bg-[#635BFF]' },
  { id: 'DONE', label: 'Done', dot: 'bg-emerald-500' },
];

function KanbanCard({
  task,
  projectName,
  assigneeName,
  assigneeAvatar,
  onOpen,
}: {
  task: Task;
  projectName: string;
  assigneeName: string;
  assigneeAvatar: string;
  onOpen: (task: Task) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: task.id });
  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md cursor-grab active:cursor-grabbing dark:border-slate-700/80 dark:bg-[#191E3A] ${
        isDragging ? 'opacity-70 ring-2 ring-[#635BFF] z-20' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <SeverityBadge severity={task.priority} />
        <span className="text-[11px] font-medium text-slate-400 truncate">
          {projectName}
        </span>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpen(task);
        }}
        className="mt-2.5 block w-full text-left text-sm font-bold text-slate-900 hover:text-[#635BFF] dark:text-white dark:hover:text-indigo-300"
      >
        {task.title}
      </button>
      {task.description && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
          {task.description}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Avatar name={assigneeName} src={assigneeAvatar} size="xs" />
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
            {formatShortDate(task.dueDate)}
          </span>
        </div>
        {task.comments.length > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 tabular-nums">
            <MessageSquare className="h-3 w-3" />
            {task.comments.length}
          </span>
        )}
      </div>
    </div>
  );
}

function KanbanColumn({
  id,
  label,
  dot,
  count,
  children,
}: {
  id: TaskStatus;
  label: string;
  dot: string;
  count: number;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col rounded-2xl border p-3 min-h-[380px] transition-colors ${
        isOver
          ? 'border-[#635BFF] bg-indigo-50/60 dark:bg-indigo-500/10'
          : 'border-slate-200/70 bg-slate-100/70 dark:border-slate-800/80 dark:bg-[#11152A]/70'
      }`}
    >
      <div className="flex items-center justify-between px-1 pb-3">
        <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
          <span className={`h-2 w-2 rounded-full ${dot}`} />
          {label}
        </span>
        <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-[11px] font-bold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
          {count}
        </span>
      </div>
      <div className="space-y-2.5 flex-1">{children}</div>
    </div>
  );
}

export function TasksView() {
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const workspaces = useAppStore((s) => s.workspaces);
  const currentUser = useAppStore((s) => s.currentUser);
  const createTask = useAppStore((s) => s.createTask);
  const updateTask = useAppStore((s) => s.updateTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const addTaskComment = useAppStore((s) => s.addTaskComment);
  const addTaskAttachment = useAppStore((s) => s.addTaskAttachment);
  const deleteTaskAttachment = useAppStore((s) => s.deleteTaskAttachment);

  const ws = workspaces[activeOrgId];
  const tasks = ws?.tasks ?? [];
  const projects = ws?.projects.filter((p) => !p.archived) ?? [];
  const members = ws?.members ?? [];

  const [viewMode, setViewMode] = useState<'kanban' | 'table' | 'calendar'>('kanban');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | Priority>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [editingTask, setEditingTask] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [formError, setFormError] = useState('');

  // Attachment form state
  const [attFileName, setAttFileName] = useState('');
  const [attUrl, setAttUrl] = useState('');
  const [attMime, setAttMime] = useState('application/pdf');
  const [attError, setAttError] = useState('');

  // Edit task form state
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAssigneeId, setEditAssigneeId] = useState('');
  const [editPriority, setEditPriority] = useState<Priority>('MEDIUM');
  const [editDueDate, setEditDueDate] = useState('2026-12-30');

  // Create form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [assigneeId, setAssigneeId] = useState(members[0]?.id ?? '');
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [dueDate, setDueDate] = useState('2026-12-30');

  const canCreate = hasPermission(currentUser.role, 'task:create');
  const canDelete = hasPermission(currentUser.role, 'task:delete');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tasks, search, priorityFilter]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const taskId = String(active.id);
    const nextStatus = String(over.id) as TaskStatus;
    const target = tasks.find((t) => t.id === taskId);
    if (!target || target.status === nextStatus) return;
    if (!COLUMNS.some((c) => c.id === nextStatus)) return;
    void updateTask(taskId, { status: nextStatus });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsed = createTaskSchema.safeParse({
      projectId: projectId || projects[0]?.id || '',
      title,
      description,
      status,
      priority,
      assigneeId: assigneeId || members[0]?.id || '',
      dueDate,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid task details');
      return;
    }
    const ok = await createTask(parsed.data);
    if (ok) {
      setCreateOpen(false);
      setTitle('');
      setDescription('');
    }
  };

  const activeTask = tasks.find((t) => t.id === activeTaskId) ?? null;

  const groupedByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of filteredTasks.slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
      const list = map.get(t.dueDate) ?? [];
      list.push(t);
      map.set(t.dueDate, list);
    }
    return Array.from(map.entries());
  }, [filteredTasks]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Tasks
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Organize sprint deliverables via drag-and-drop Kanban, data table, or calendar.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setProjectId(projects[0]?.id ?? '');
              setAssigneeId(members[0]?.id ?? '');
              setFormError('');
              setCreateOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#5248E5] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New Task
          </button>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              aria-label="Search tasks"
              className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#14182D] dark:text-white"
            />
          </div>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | Priority)}
            aria-label="Filter tasks by priority"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#14182D] dark:text-slate-200"
          >
            <option value="ALL">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 p-1 self-start dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === 'kanban'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#14182D] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Columns3 className="h-3.5 w-3.5" />
            Kanban
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === 'table'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#14182D] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Table
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === 'calendar'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#14182D] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Calendar
          </button>
        </div>
      </div>

      {/* View Content */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={Columns3}
          title="No tasks found"
          description="Create a task or clear filters to populate the workspace board."
          actionLabel={canCreate ? 'New Task' : undefined}
          onAction={canCreate ? () => setCreateOpen(true) : undefined}
        />
      ) : viewMode === 'kanban' ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragEnd={handleDragEnd}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {COLUMNS.map((col) => {
              const colTasks = filteredTasks.filter((t) => t.status === col.id);
              return (
                <KanbanColumn
                  key={col.id}
                  id={col.id}
                  label={col.label}
                  dot={col.dot}
                  count={colTasks.length}
                >
                  {colTasks.map((task) => {
                    const project = projects.find((p) => p.id === task.projectId);
                    const assignee = members.find((m) => m.id === task.assigneeId);
                    return (
                      <KanbanCard
                        key={task.id}
                        task={task}
                        projectName={project?.name ?? 'General'}
                        assigneeName={assignee?.name ?? 'Unassigned'}
                        assigneeAvatar={assignee?.avatarUrl ?? ''}
                        onOpen={(t) => setActiveTaskId(t.id)}
                      />
                    );
                  })}
                </KanbanColumn>
              );
            })}
          </div>
        </DndContext>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Assignee</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredTasks.map((task) => {
                const project = projects.find((p) => p.id === task.projectId);
                const assignee = members.find((m) => m.id === task.assigneeId);
                return (
                  <tr
                    key={task.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      <button
                        type="button"
                        onClick={() => setActiveTaskId(task.id)}
                        className="hover:text-[#635BFF] text-left"
                      >
                        {task.title}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {project?.name ?? 'General'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                        {assignee && (
                          <Avatar name={assignee.name} src={assignee.avatarUrl} size="xs" />
                        )}
                        <span className="whitespace-nowrap">
                          {assignee?.name ?? 'Unassigned'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <SeverityBadge severity={task.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={task.status}
                        onChange={(e) =>
                          void updateTask(task.id, { status: e.target.value as TaskStatus })
                        }
                        aria-label={`Change status for ${task.title}`}
                        className="rounded-lg border border-slate-200 bg-transparent px-2 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                      >
                        {COLUMNS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatShortDate(task.dueDate)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([date, list]) => (
            <section
              key={date}
              className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]"
            >
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white tabular-nums mb-3">
                {formatShortDate(date)} · {list.length} {list.length === 1 ? 'task' : 'tasks'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {list.map((task) => {
                  const assignee = members.find((m) => m.id === task.assigneeId);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => setActiveTaskId(task.id)}
                      className="flex flex-col rounded-xl border border-slate-200/80 p-3 text-left transition-colors hover:border-[#635BFF]/50 dark:border-slate-700/80"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <TaskStatusBadge status={task.status} />
                        <SeverityBadge severity={task.priority} />
                      </div>
                      <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                        {task.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {assignee?.name ?? 'Unassigned'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Task Detail, Edit, Attachments, History & Comments Modal */}
      <Modal
        open={Boolean(activeTask)}
        onClose={() => {
          setActiveTaskId(null);
          setEditingTask(false);
          setCommentText('');
          setAttError('');
        }}
        title={activeTask?.title ?? 'Task'}
        description={activeTask?.description || 'No description provided.'}
        maxWidthClass="max-w-2xl"
      >
        {activeTask && (() => {
          const currentMember = members.find((m) => m.email === currentUser.email);
          const mayEdit = canEditTask(
            currentUser.role,
            activeTask.assigneeId === currentMember?.id
          );
          const attachments = activeTask.attachments ?? [];
          const history = activeTask.history ?? [];

          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={activeTask.status}
                  onChange={(e) =>
                    void updateTask(activeTask.id, { status: e.target.value as TaskStatus })
                  }
                  aria-label="Update task status"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
                >
                  {COLUMNS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <SeverityBadge severity={activeTask.priority} />
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Due {formatShortDate(activeTask.dueDate)}
                </span>
                <div className="ml-auto flex items-center gap-1.5">
                  {mayEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!editingTask) {
                          setEditTitle(activeTask.title);
                          setEditDescription(activeTask.description);
                          setEditAssigneeId(activeTask.assigneeId);
                          setEditPriority(activeTask.priority);
                          setEditDueDate(activeTask.dueDate);
                        }
                        setEditingTask((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      {editingTask ? 'Close Edit' : 'Edit'}
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(activeTask.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              </div>

              {editingTask && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await updateTask(activeTask.id, {
                      title: editTitle.trim(),
                      description: editDescription.trim(),
                      assigneeId: editAssigneeId,
                      priority: editPriority,
                      dueDate: editDueDate,
                    });
                    if (ok) setEditingTask(false);
                  }}
                  className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-500/30 dark:bg-indigo-500/5"
                >
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Task title"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
                  />
                  <textarea
                    rows={2}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="Description"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={editAssigneeId}
                      onChange={(e) => setEditAssigneeId(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={editPriority}
                      onChange={(e) => setEditPriority(e.target.value as Priority)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="CRITICAL">Critical</option>
                    </select>
                    <input
                      type="date"
                      value={editDueDate}
                      onChange={(e) => setEditDueDate(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingTask(false)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium dark:border-slate-700 dark:bg-transparent"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#635BFF] px-3 py-1 text-xs font-semibold text-white hover:bg-[#5248E5]"
                    >
                      Save Task
                    </button>
                  </div>
                </form>
              )}

              {/* Attachments Section */}
              <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-2.5">
                  <Paperclip className="h-3.5 w-3.5 text-[#635BFF]" />
                  Attachments ({attachments.length})
                </h4>
                <div className="space-y-2 mb-3">
                  {attachments.length === 0 ? (
                    <p className="text-xs text-slate-400">No files linked yet.</p>
                  ) : (
                    attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs dark:border-slate-700"
                      >
                        <div className="min-w-0">
                          <a
                            href={isSafeHttpUrl(att.url) ? att.url : '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#635BFF] hover:underline truncate max-w-xs"
                          >
                            {att.fileName}
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                          <p className="text-[11px] text-slate-400">
                            {att.mimeType} · {(att.sizeBytes / 1024).toFixed(0)} KB · {att.uploadedBy}
                          </p>
                        </div>
                        {currentUser.role !== 'VIEWER' && (
                          <button
                            type="button"
                            onClick={() => void deleteTaskAttachment(activeTask.id, att.id)}
                            aria-label={`Remove ${att.fileName}`}
                            className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
                {currentUser.role !== 'VIEWER' && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setAttError('');
                      if (!attFileName.trim() || !attUrl.trim()) {
                        setAttError('Enter both a file name and a safe https:// URL.');
                        return;
                      }
                      if (!isSafeHttpUrl(attUrl)) {
                        setAttError('Only http://, https://, or relative URLs are permitted.');
                        return;
                      }
                      const ok = await addTaskAttachment(activeTask.id, {
                        fileName: attFileName.trim(),
                        mimeType: attMime,
                        sizeBytes: 102400,
                        url: attUrl.trim(),
                      });
                      if (ok) {
                        setAttFileName('');
                        setAttUrl('');
                      }
                    }}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                  >
                    <input
                      type="text"
                      value={attFileName}
                      onChange={(e) => setAttFileName(e.target.value)}
                      placeholder="spec-v2.pdf"
                      className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
                    />
                    <input
                      type="url"
                      value={attUrl}
                      onChange={(e) => setAttUrl(e.target.value)}
                      placeholder="https://docs.example.com/file.pdf"
                      className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
                    />
                    <select
                      value={attMime}
                      onChange={(e) => setAttMime(e.target.value)}
                      className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
                    >
                      <option value="application/pdf">PDF</option>
                      <option value="image/png">PNG</option>
                      <option value="text/plain">Text</option>
                      <option value="application/json">JSON</option>
                      <option value="application/zip">ZIP</option>
                    </select>
                    <button
                      type="submit"
                      className="sm:col-span-2 rounded-xl border border-[#635BFF] px-2.5 py-1.5 text-xs font-semibold text-[#635BFF] hover:bg-indigo-50 dark:hover:bg-indigo-500/15"
                    >
                      Attach
                    </button>
                    {attError && (
                      <p className="sm:col-span-12 text-[11px] text-rose-600 dark:text-rose-400">
                        {attError}
                      </p>
                    )}
                  </form>
                )}
              </div>

              {/* History Timeline */}
              {history.length > 0 && (
                <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-2.5">
                    <Clock className="h-3.5 w-3.5 text-[#635BFF]" />
                    Task History ({history.length})
                  </h4>
                  <div className="space-y-2 border-l border-slate-200 pl-3.5 max-h-32 overflow-y-auto dark:border-slate-700">
                    {history.map((h) => (
                      <div key={h.id} className="text-xs">
                        <p className="text-slate-700 dark:text-slate-300">
                          <strong className="text-slate-900 dark:text-white">{h.actorName}</strong>{' '}
                          changed <span className="font-medium">{h.field}</span> from{' '}
                          <span className="font-mono">{h.fromValue}</span> to{' '}
                          <span className="font-mono font-semibold">{h.toValue}</span>
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {formatRelativeTime(h.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Comments */}
              <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3">
                  Comments ({activeTask.comments.length})
                </h4>
                <div className="space-y-2.5 max-h-40 overflow-y-auto mb-3">
                  {activeTask.comments.length === 0 ? (
                    <p className="text-xs text-slate-400">No comments yet.</p>
                  ) : (
                    activeTask.comments.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60"
                      >
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {c.authorName}
                        </span>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                          {c.body}
                        </p>
                      </div>
                    ))
                  )}
                </div>
                {currentUser.role !== 'VIEWER' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!commentText.trim()) return;
                      void addTaskComment(activeTask.id, commentText.trim());
                      setCommentText('');
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Add a comment..."
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#635BFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5248E5]"
                    >
                      Post
                    </button>
                  </form>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={async () => {
          if (!deleteTargetId) return;
          await deleteTask(deleteTargetId);
          setDeleteTargetId(null);
          setActiveTaskId(null);
        }}
        title="Delete Task"
        description="Permanently remove this task, its comments, attachments, and history? This cannot be undone."
        confirmLabel="Delete Task"
      />

      {/* Create Task Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Task"
        description="Assign work to a project member and place it on the board."
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Task Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Verify RBAC API policies"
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
              placeholder="Optional acceptance notes"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Project
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Assignee
              </label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Column
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                {COLUMNS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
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
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#635BFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5248E5]"
            >
              Create Task
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
