import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  Search,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { NavRoute } from '../../domain/types';

export function CommandPalette() {
  const open = useAppStore((s) => s.commandOpen);
  const setOpen = useAppStore((s) => s.setCommandOpen);
  const setRoute = useAppStore((s) => s.setRoute);
  const setSelectedIncidentId = useAppStore((s) => s.setSelectedIncidentId);
  const setSelectedProjectId = useAppStore((s) => s.setSelectedProjectId);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeOrgId = useAppStore((s) => s.activeOrgId);

  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const ws = workspaces[activeOrgId];
  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    const pages: Array<{ id: NavRoute; label: string }> = [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'projects', label: 'Projects' },
      { id: 'tasks', label: 'Tasks (Kanban, Table, Calendar)' },
      { id: 'incidents', label: 'Incidents' },
      { id: 'teams', label: 'Teams & Access Control' },
      { id: 'notifications', label: 'Notifications' },
      { id: 'reports', label: 'Reports & Analytics' },
      { id: 'settings', label: 'Settings' },
    ];
    return {
      pages: pages.filter((p) => !q || p.label.toLowerCase().includes(q)),
      projects: (ws?.projects ?? [])
        .filter(
          (p) =>
            !q ||
            p.name.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q)
        )
        .slice(0, 4),
      tasks: (ws?.tasks ?? [])
        .filter((t) => !q || t.title.toLowerCase().includes(q))
        .slice(0, 4),
      incidents: (ws?.incidents ?? [])
        .filter(
          (i) =>
            !q ||
            i.title.toLowerCase().includes(q) ||
            i.code.toLowerCase().includes(q)
        )
        .slice(0, 4),
    };
  }, [q, ws]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Global search"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
        onClick={() => setOpen(false)}
      />
      <div className="relative z-10 w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#14182D] overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page, project, task, or incident..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {results.pages.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-semibold text-slate-400">
                Navigation
              </p>
              {results.pages.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setRoute(p.id);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-indigo-50 hover:text-[#635BFF] dark:text-slate-200 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
                >
                  <span className="flex items-center gap-2.5">
                    <LayoutDashboard className="h-4 w-4 text-slate-400" />
                    {p.label}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 opacity-60" />
                </button>
              ))}
            </div>
          )}

          {results.projects.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-semibold text-slate-400">
                Projects
              </p>
              {results.projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedProjectId(p.id);
                    setRoute('projects');
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-indigo-50 hover:text-[#635BFF] dark:text-slate-200 dark:hover:bg-indigo-500/15"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <FolderKanban className="h-4 w-4 text-blue-500 shrink-0" />
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0 ml-2">
                    {p.progress}%
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.tasks.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-semibold text-slate-400">
                Tasks
              </p>
              {results.tasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setRoute('tasks');
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-indigo-50 hover:text-[#635BFF] dark:text-slate-200 dark:hover:bg-indigo-500/15"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <CheckSquare className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span className="truncate">{t.title}</span>
                  </span>
                  <span className="text-xs text-slate-400 shrink-0 ml-2">
                    {t.status.replace('_', ' ')}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.incidents.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-semibold text-slate-400">
                Incidents
              </p>
              {results.incidents.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  onClick={() => {
                    setSelectedIncidentId(i.id);
                    setRoute('incidents');
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-indigo-50 hover:text-[#635BFF] dark:text-slate-200 dark:hover:bg-indigo-500/15"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                    <span className="font-mono-tabular text-xs text-slate-400">
                      #{i.code}
                    </span>
                    <span className="truncate">{i.title}</span>
                  </span>
                  <span className="text-xs text-slate-400 shrink-0 ml-2">
                    {i.severity}
                  </span>
                </button>
              ))}
            </div>
          )}

          {results.pages.length === 0 &&
            results.projects.length === 0 &&
            results.tasks.length === 0 &&
            results.incidents.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No matching items found for &ldquo;{query}&rdquo;.
              </p>
            )}
        </div>
      </div>
    </div>
  );
}
