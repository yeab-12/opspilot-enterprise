import { useEffect, useState } from 'react';
import { Bell, Building2, Moon, Palette, Plus, ShieldCheck, Sun, User } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { ROLE_LABELS, hasPermission } from '../../domain/permissions';
import { Avatar } from '../../components/ui/Avatar';

export function SettingsView() {
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const workspaces = useAppStore((s) => s.workspaces);
  const currentUser = useAppStore((s) => s.currentUser);
  const authMode = useAppStore((s) => s.authMode);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const createOrganization = useAppStore((s) => s.createOrganization);
  const updateOrganization = useAppStore((s) => s.updateOrganization);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const notificationPrefs = useAppStore((s) => s.notificationPrefs);
  const setNotificationPref = useAppStore((s) => s.setNotificationPref);
  const setAuthModalOpen = useAppStore((s) => s.setAuthModalOpen);

  const org = workspaces[activeOrgId]?.organization;
  const [orgName, setOrgName] = useState(org?.name ?? '');
  const [industry, setIndustry] = useState(org?.industry ?? '');
  const [profileName, setProfileName] = useState(currentUser.name);
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgIndustry, setNewOrgIndustry] = useState('');
  const canManageOrg = hasPermission(currentUser.role, 'org:manage');

  // Keep controlled inputs synchronized when switching organizations or profile
  useEffect(() => {
    setOrgName(org?.name ?? '');
    setIndustry(org?.industry ?? '');
  }, [activeOrgId, org?.name, org?.industry]);

  useEffect(() => {
    setProfileName(currentUser.name);
  }, [currentUser.name]);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure workspace details, profile, appearance, notifications, and account security.
        </p>
      </div>

      {/* Profile Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar name={currentUser.name} src={currentUser.avatarUrl} size="xl" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {currentUser.name}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {currentUser.email}
              </p>
              <p className="mt-1 text-xs font-semibold text-[#635BFF] dark:text-indigo-300">
                {ROLE_LABELS[currentUser.role]} ·{' '}
                {authMode === 'demo' ? 'Demo Workspace Preview' : 'Authenticated Live Session'}
              </p>
            </div>
          </div>
          {authMode === 'demo' && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5248E5] whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!profileName.trim()) return;
            void updateProfile(profileName.trim());
          }}
          className="mt-5 flex flex-col sm:flex-row sm:items-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800"
        >
          <div className="flex-1">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-[#635BFF]" />
              Display Name
            </label>
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F1326] dark:text-slate-200"
          >
            Update Profile
          </button>
        </form>
      </section>

      {/* Organization Settings */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Building2 className="h-4 w-4 text-[#635BFF]" />
          Organization Details
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void updateOrganization(orgName, industry);
          }}
          className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Organization Name
            </label>
            <input
              type="text"
              disabled={!canManageOrg}
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:opacity-60 dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Industry
            </label>
            <input
              type="text"
              disabled={!canManageOrg}
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:opacity-60 dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
          </div>
          {canManageOrg && (
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                className="rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5248E5]"
              >
                Save Organization
              </button>
            </div>
          )}
        </form>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newOrgName.trim() || !newOrgIndustry.trim()) return;
            const ok = await createOrganization(newOrgName.trim(), newOrgIndustry.trim());
            if (ok) {
              setNewOrgName('');
              setNewOrgIndustry('');
            }
          }}
          className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800"
        >
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-1.5">
            <Plus className="h-3.5 w-3.5 text-[#635BFF]" />
            Create Additional Isolated Organization
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="Organization name"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
            <input
              type="text"
              value={newOrgIndustry}
              onChange={(e) => setNewOrgIndustry(e.target.value)}
              placeholder="Industry (e.g., FinTech)"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0F1326] dark:text-white"
            />
            <button
              type="submit"
              className="rounded-xl border border-[#635BFF] px-4 py-2 text-xs font-semibold text-[#635BFF] hover:bg-indigo-50 dark:hover:bg-indigo-500/15"
            >
              Create Workspace
            </button>
          </div>
        </form>
      </section>

      {/* Appearance */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Palette className="h-4 w-4 text-[#635BFF]" />
          Appearance Theme
        </h2>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors ${
              theme === 'light'
                ? 'border-[#635BFF] bg-indigo-50/50 dark:bg-indigo-500/10'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <Sun className="h-5 w-5 text-amber-500" />
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">Light Mode</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Crisp neutral canvas with navy sidebar
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors ${
              theme === 'dark'
                ? 'border-[#635BFF] bg-indigo-50/50 dark:bg-indigo-500/10'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <Moon className="h-5 w-5 text-indigo-400" />
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">Dark Mode</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Low-glare midnight surfaces for night ops
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Notification Preferences */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#635BFF]" />
          Notification Preferences
        </h2>
        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/70">
          {(
            [
              ['incidentAlerts', 'Critical Incident Alerts', 'Notify immediately when high-severity incidents open or escalate.'],
              ['taskAssignments', 'Task Assignments & Comments', 'Receive alerts when tasks are assigned to you or reviewed.'],
              ['projectDeadlines', 'Project Deadline Reminders', 'Highlight milestones due within 3 days.'],
              ['teamUpdates', 'Team & Role Changes', 'Track invitations and role assignments.'],
            ] as const
          ).map(([key, label, desc]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-4 py-3 cursor-pointer"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {label}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{desc}</p>
              </div>
              <input
                type="checkbox"
                checked={notificationPrefs[key]}
                onChange={(e) => setNotificationPref(key, e.target.checked)}
                className="h-4 w-4 rounded accent-[#635BFF]"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Security Overview */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800/80 dark:bg-[#14182D]">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          Security &amp; Session Posture
        </h2>
        <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
          <li>Short-lived Firebase ID tokens are retrieved on demand and never persisted in localStorage.</li>
          <li>Every protected API route verifies cryptographic token signatures, role permissions, and tenant ownership server-side.</li>
          <li>All database operations execute via parameterized Drizzle ORM queries scoped by organization.</li>
        </ul>
      </section>
    </div>
  );
}
