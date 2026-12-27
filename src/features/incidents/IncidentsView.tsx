import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  MessageSquare,
  Plus,
  Search,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { hasPermission } from '../../domain/permissions';
import { getAllowedIncidentNextStatuses } from '../../domain/workflows';
import { createIncidentSchema } from '../../domain/schemas';
import {
  IncidentStatusBadge,
  SeverityBadge,
} from '../../components/ui/StatusBadge';
import { Avatar } from '../../components/ui/Avatar';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatRelativeTime } from '../../lib/utils';
import type { IncidentStatus, Priority } from '../../domain/types';

export function IncidentsView() {
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const workspaces = useAppStore((s) => s.workspaces);
  const currentUser = useAppStore((s) => s.currentUser);
  const createIncident = useAppStore((s) => s.createIncident);
  const updateIncident = useAppStore((s) => s.updateIncident);
  const addIncidentComment = useAppStore((s) => s.addIncidentComment);
  const selectedIncidentId = useAppStore((s) => s.selectedIncidentId);
  const setSelectedIncidentId = useAppStore((s) => s.setSelectedIncidentId);

  const ws = workspaces[activeOrgId];
  const incidents = ws?.incidents ?? [];
  const projects = ws?.projects.filter((p) => !p.archived) ?? [];
  const members = ws?.members ?? [];

  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | Priority>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | IncidentStatus>('ALL');
  const [reportOpen, setReportOpen] = useState(false);
  const [formError, setFormError] = useState('');

  // Report form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Infrastructure');
  const [severity, setSeverity] = useState<Priority>('HIGH');
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [assigneeId, setAssigneeId] = useState(members[0]?.id ?? '');

  // Detail modal states
  const [resolutionDraft, setResolutionDraft] = useState('');
  const [commentDraft, setCommentDraft] = useState('');

  const canCreate = hasPermission(currentUser.role, 'incident:create');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incidents.filter((inc) => {
      if (severityFilter !== 'ALL' && inc.severity !== severityFilter) return false;
      if (statusFilter !== 'ALL' && inc.status !== statusFilter) return false;
      if (
        q &&
        !inc.title.toLowerCase().includes(q) &&
        !inc.code.toLowerCase().includes(q) &&
        !inc.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [incidents, search, severityFilter, statusFilter]);

  const activeIncident =
    incidents.find((i) => i.id === selectedIncidentId) ?? null;

  const openCount = incidents.filter(
    (i) => i.status !== 'RESOLVED' && i.status !== 'CLOSED'
  ).length;
  const criticalCount = incidents.filter(
    (i) =>
      (i.severity === 'CRITICAL' || i.severity === 'HIGH') &&
      i.status !== 'RESOLVED' &&
      i.status !== 'CLOSED'
  ).length;
  const resolvedCount = incidents.filter(
    (i) => i.status === 'RESOLVED' || i.status === 'CLOSED'
  ).length;

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsed = createIncidentSchema.safeParse({
      title,
      description,
      category,
      severity,
      projectId: projectId || projects[0]?.id || '',
      assigneeId: assigneeId || members[0]?.id || '',
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid incident fields');
      return;
    }
    const ok = await createIncident(parsed.data);
    if (ok) {
      setReportOpen(false);
      setTitle('');
      setDescription('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Incidents
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Triage outages, enforce lifecycle transitions, and audit resolution timelines.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setProjectId(projects[0]?.id ?? '');
              setAssigneeId(members[0]?.id ?? '');
              setFormError('');
              setReportOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Report Incident
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Open Incidents
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {openCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            High / Critical Unresolved
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
            {criticalCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Resolved / Closed
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {resolvedCount}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, title, or category..."
            aria-label="Search incidents"
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#14182D] dark:text-white"
          />
        </div>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | Priority)}
          aria-label="Filter incidents by severity"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#14182D] dark:text-slate-200"
        >
          <option value="ALL">All Severities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | IncidentStatus)}
          aria-label="Filter incidents by status"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#14182D] dark:text-slate-200"
        >
          <option value="ALL">All Statuses</option>
          <option value="OPEN">Open</option>
          <option value="ACKNOWLEDGED">Acknowledged</option>
          <option value="INVESTIGATING">Investigating</option>
          <option value="RESOLVED">Resolved</option>
          <option value="CLOSED">Closed</option>
        </select>
      </div>

      {/* Incident Queue Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No incidents match filters"
          description="Operational systems look clear, or adjust filters to inspect resolved items."
          actionLabel={canCreate ? 'Report Incident' : undefined}
          onAction={canCreate ? () => setReportOpen(true) : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Incident</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assignee</th>
                <th className="px-4 py-3 text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filtered.map((inc) => {
                const assignee = members.find((m) => m.id === inc.assigneeId);
                return (
                  <tr
                    key={inc.id}
                    onClick={() => {
                      setResolutionDraft(inc.resolutionNotes);
                      setSelectedIncidentId(inc.id);
                    }}
                    className="cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 font-mono-tabular text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      #{inc.code}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {inc.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {inc.category}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <SeverityBadge severity={inc.severity} />
                    </td>
                    <td className="px-4 py-3">
                      <IncidentStatusBadge status={inc.status} />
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
                    <td className="px-4 py-3 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatRelativeTime(inc.updatedAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Incident Detail & Lifecycle Modal */}
      <Modal
        open={Boolean(activeIncident)}
        onClose={() => {
          setSelectedIncidentId(null);
          setCommentDraft('');
        }}
        title={
          activeIncident ? `#${activeIncident.code} — ${activeIncident.title}` : 'Incident'
        }
        description={activeIncident?.description}
        maxWidthClass="max-w-2xl"
      >
        {activeIncident && (() => {
          const nextStatuses = getAllowedIncidentNextStatuses(
            activeIncident.status,
            currentUser.role
          );
          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <IncidentStatusBadge status={activeIncident.status} />
                {currentUser.role !== 'VIEWER' ? (
                  <>
                    <select
                      value={activeIncident.severity}
                      onChange={(e) =>
                        void updateIncident(activeIncident.id, {
                          severity: e.target.value as Priority,
                        })
                      }
                      aria-label="Update incident severity"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#0F1326] dark:text-slate-200"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="CRITICAL">Critical</option>
                    </select>
                    <select
                      value={activeIncident.assigneeId}
                      onChange={(e) =>
                        void updateIncident(activeIncident.id, {
                          assigneeId: e.target.value,
                        })
                      }
                      aria-label="Reassign incident owner"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#0F1326] dark:text-slate-200"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          Owner: {m.name}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <SeverityBadge severity={activeIncident.severity} />
                )}
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {activeIncident.category}
                </span>
              </div>

              {/* Lifecycle Transitions & Notes */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                  Advance Incident Lifecycle &amp; Resolution Notes
                </p>
                <div className="mb-3 flex gap-2">
                  <input
                    type="text"
                    value={resolutionDraft}
                    onChange={(e) => setResolutionDraft(e.target.value)}
                    placeholder="Investigation findings or resolution summary..."
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
                  />
                  {currentUser.role !== 'VIEWER' && (
                    <button
                      type="button"
                      onClick={() =>
                        void updateIncident(activeIncident.id, {
                          resolutionNotes: resolutionDraft,
                        })
                      }
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0F1326] dark:text-slate-200"
                    >
                      Save Note
                    </button>
                  )}
                </div>
                {nextStatuses.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Your current role ({currentUser.role.replace('_', ' ')}) has no permitted transitions from {activeIncident.status}.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {nextStatuses.map((target) => (
                      <button
                        key={target}
                        type="button"
                        onClick={() =>
                          void updateIncident(activeIncident.id, {
                            status: target,
                            resolutionNotes:
                              target === 'RESOLVED' || target === 'CLOSED'
                                ? resolutionDraft || activeIncident.resolutionNotes
                                : activeIncident.resolutionNotes,
                            note: resolutionDraft || `Moved to ${target}`,
                          })
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                          target === 'RESOLVED'
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-[#635BFF] text-white hover:bg-[#5248E5]'
                        }`}
                      >
                        Move to {target}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Audit Timeline */}
              <div>
                <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-3">
                  <Clock className="h-3.5 w-3.5 text-[#635BFF]" />
                  Audit Timeline
                </h4>
                <div className="space-y-3 border-l border-slate-200 pl-4 dark:border-slate-700">
                  {activeIncident.history.map((h) => (
                    <div key={h.id} className="text-xs">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {h.actorName}{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : `logged as ${h.toStatus}`}
                        </span>
                      </p>
                      {h.note && (
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                          {h.note}
                        </p>
                      )}
                      <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                        {formatRelativeTime(h.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Comments */}
              <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  <MessageSquare className="h-3.5 w-3.5 text-slate-400" />
                  Discussion ({activeIncident.comments.length})
                </h4>
                <div className="space-y-2 max-h-40 overflow-y-auto mb-3">
                  {activeIncident.comments.map((c) => (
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
                  ))}
                </div>
                {currentUser.role !== 'VIEWER' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!commentDraft.trim()) return;
                      void addIncidentComment(activeIncident.id, commentDraft.trim());
                      setCommentDraft('');
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      placeholder="Add investigation update..."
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

      {/* Report Incident Modal */}
      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report New Incident"
        description="Log an operational issue for immediate triage and ownership."
      >
        <form onSubmit={(e) => void handleReportSubmit(e)} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Incident Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Auth service timeout in EU zone"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Impact Description
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe customer impact, affected endpoints, and symptoms..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <input
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Severity
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as Priority)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Project
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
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
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
            >
              Submit Incident
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
