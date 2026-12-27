import { useState } from 'react';
import { Building2, Mail, Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { ROLE_LABELS, ROLE_ORDER, hasPermission } from '../../domain/permissions';
import { createDepartmentSchema, createInvitationSchema } from '../../domain/schemas';
import { Avatar } from '../../components/ui/Avatar';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatShortDate } from '../../lib/utils';
import type { Role, TeamMember } from '../../domain/types';

export function TeamsView() {
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const workspaces = useAppStore((s) => s.workspaces);
  const currentUser = useAppStore((s) => s.currentUser);
  const inviteMember = useAppStore((s) => s.inviteMember);
  const revokeInvitation = useAppStore((s) => s.revokeInvitation);
  const updateMember = useAppStore((s) => s.updateMember);
  const createDepartment = useAppStore((s) => s.createDepartment);
  const deleteDepartment = useAppStore((s) => s.deleteDepartment);

  const ws = workspaces[activeOrgId];
  const members = ws?.members ?? [];
  const departments = ws?.departments ?? [];
  const invitations = ws?.invitations ?? [];
  const tasks = ws?.tasks ?? [];
  const incidents = ws?.incidents ?? [];

  const [inviteOpen, setInviteOpen] = useState(false);
  const [deptOpen, setDeptOpen] = useState(false);
  const [detailMember, setDetailMember] = useState<TeamMember | null>(null);
  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);
  const [deleteDeptId, setDeleteDeptId] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('TEAM_MEMBER');
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? '');
  const [formError, setFormError] = useState('');

  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptError, setDeptError] = useState('');

  const canInvite = hasPermission(currentUser.role, 'team:invite');
  const canManageRoles = hasPermission(currentUser.role, 'team:manage_roles');

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsed = createInvitationSchema.safeParse({
      email,
      role,
      departmentId: departmentId || departments[0]?.id || '',
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid email');
      return;
    }
    const ok = await inviteMember(parsed.data);
    if (ok) {
      setInviteOpen(false);
      setEmail('');
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeptError('');
    const parsed = createDepartmentSchema.safeParse({ name: deptName, description: deptDesc });
    if (!parsed.success) {
      setDeptError(parsed.error.issues[0]?.message ?? 'Invalid department');
      return;
    }
    const ok = await createDepartment(parsed.data.name, parsed.data.description);
    if (ok) {
      setDeptName('');
      setDeptDesc('');
      setDeptOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Teams &amp; Access Control
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage departments, role-based access permissions, and workspace invitations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManageRoles && (
            <button
              type="button"
              onClick={() => {
                setDeptError('');
                setDeptOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#14182D] dark:text-slate-200"
            >
              <Building2 className="h-4 w-4" />
              New Department
            </button>
          )}
          {canInvite && (
            <button
              type="button"
              onClick={() => {
                setDepartmentId(departments[0]?.id ?? '');
                setFormError('');
                setInviteOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#635BFF] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#5248E5] whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4" />
              Invite Member
            </button>
          )}
        </div>
      </div>

      {/* Member Directory */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {members.map((member) => {
              const dept = departments.find((d) => d.id === member.departmentId);
              return (
                <tr key={member.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setDetailMember(member)}
                      className="flex items-center gap-3 text-left"
                    >
                      <Avatar name={member.name} src={member.avatarUrl} size="md" />
                      <div>
                        <p className="font-semibold text-slate-900 hover:text-[#635BFF] dark:text-white dark:hover:text-indigo-300">
                          {member.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {member.title} · {member.email}
                        </p>
                      </div>
                    </button>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {dept?.name ?? 'General'}
                  </td>
                  <td className="px-4 py-3">
                    {canManageRoles ? (
                      <select
                        value={member.role}
                        onChange={(e) =>
                          void updateMember(member.id, { role: e.target.value as Role })
                        }
                        aria-label={`Change role for ${member.name}`}
                        className="rounded-lg border border-slate-200 bg-transparent px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                      >
                        {ROLE_ORDER.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#635BFF]" />
                        {ROLE_LABELS[member.role]}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {canManageRoles ? (
                      <button
                        type="button"
                        onClick={() =>
                          void updateMember(member.id, { active: !member.active })
                        }
                        className={`rounded-md px-2 py-0.5 text-xs font-semibold transition-colors ${
                          member.active
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {member.active ? 'Active' : 'Inactive'}
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        {member.active ? 'Active' : 'Inactive'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {formatShortDate(member.joinedAt)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Departments Grid */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#635BFF]" />
            Departments ({departments.length})
          </h2>
          {canManageRoles && (
            <button
              type="button"
              onClick={() => {
                setDeptError('');
                setDeptOpen(true);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#635BFF] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Department
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {departments.map((d) => {
            const count = members.filter((m) => m.departmentId === d.id).length;
            return (
              <div
                key={d.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200/80 p-3.5 dark:border-slate-700/80"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{d.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {d.description || 'Operational department'}
                    </p>
                  </div>
                  {canManageRoles && departments.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setDeleteDeptId(d.id)}
                      aria-label={`Delete department ${d.name}`}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-3 text-xs font-semibold text-[#635BFF] dark:text-indigo-300 tabular-nums">
                  {count} {count === 1 ? 'member' : 'members'}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pending Invitations */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#635BFF]" />
            Pending Invitations ({invitations.length})
          </h2>
          {canInvite && (
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#635BFF] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" />
              Send Invite
            </button>
          )}
        </div>
        {invitations.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No pending invitations.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {inv.email}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Role: {ROLE_LABELS[inv.role]} · Invited by {inv.invitedBy}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                    {inv.status}
                  </span>
                  {canInvite && inv.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => setRevokeTargetId(inv.id)}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Member Detail Modal */}
      <Modal
        open={Boolean(detailMember)}
        onClose={() => setDetailMember(null)}
        title={detailMember?.name ?? 'Member Profile'}
        description={detailMember ? `${detailMember.title} · ${detailMember.email}` : undefined}
      >
        {detailMember && (() => {
          const memberTasks = tasks.filter((t) => t.assigneeId === detailMember.id);
          const memberIncidents = incidents.filter((i) => i.assigneeId === detailMember.id);
          const dept = departments.find((d) => d.id === detailMember.departmentId);
          return (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Role</p>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {ROLE_LABELS[detailMember.role]}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Department</p>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {dept?.name ?? 'General'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Assigned Tasks</p>
                  <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {memberTasks.length} ({memberTasks.filter((t) => t.status === 'DONE').length} done)
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Assigned Incidents</p>
                  <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {memberIncidents.length}
                  </p>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Invite Member Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Team Member"
        description="Assign an organizational role and department before sending."
      >
        <form onSubmit={(e) => void handleInvite(e)} className="space-y-4">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Work Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                {ROLE_ORDER.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Department
              </label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#635BFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5248E5]"
            >
              Send Invitation
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Department Modal */}
      <Modal
        open={deptOpen}
        onClose={() => setDeptOpen(false)}
        title="Create Department"
        description="Group team members by function or operational domain."
      >
        <form onSubmit={(e) => void handleCreateDept(e)} className="space-y-4">
          {deptError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {deptError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Department Name
            </label>
            <input
              type="text"
              required
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="e.g., Reliability Engineering"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <input
              type="text"
              value={deptDesc}
              onChange={(e) => setDeptDesc(e.target.value)}
              placeholder="Brief scope of responsibility"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#635BFF] focus:outline-none dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDeptOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#635BFF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5248E5]"
            >
              Create Department
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(revokeTargetId)}
        onClose={() => setRevokeTargetId(null)}
        onConfirm={async () => {
          if (!revokeTargetId) return;
          await revokeInvitation(revokeTargetId);
          setRevokeTargetId(null);
        }}
        title="Revoke Invitation"
        description="Remove this pending invitation so it can no longer be accepted?"
        confirmLabel="Revoke Invite"
      />

      <ConfirmDialog
        open={Boolean(deleteDeptId)}
        onClose={() => setDeleteDeptId(null)}
        onConfirm={async () => {
          if (!deleteDeptId) return;
          await deleteDepartment(deleteDeptId);
          setDeleteDeptId(null);
        }}
        title="Delete Department"
        description="Remove this department from the organization directory?"
        confirmLabel="Delete Department"
      />
    </div>
  );
}
