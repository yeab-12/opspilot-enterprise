import { useState } from 'react';
import { Database, Lock, ShieldCheck } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { useAppStore } from '../../store/useAppStore';
import { authFetch, signInWithGoogle } from '../../lib/firebase';
import type { Organization, Role } from '../../domain/types';

export function AuthModal() {
  const open = useAppStore((s) => s.authModalOpen);
  const setOpen = useAppStore((s) => s.setAuthModalOpen);
  const hydrateLiveSession = useAppStore((s) => s.hydrateLiveSession);
  const addToast = useAppStore((s) => s.addToast);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError('');
    try {
      const cred = await signInWithGoogle();
      const res = await authFetch('/api/v1/auth/sync', { method: 'POST' });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Failed to sync workspace with server.');
      }
      const data = (await res.json()) as {
        user: { uid: string; email: string; name: string; avatarUrl: string };
        organizations: Array<Organization & { role: Role }>;
        pendingInvitations?: import('../../domain/types').PendingUserInvitation[];
        preferences?: import('../../domain/types').UserPreferences;
      };
      await hydrateLiveSession(
        {
          uid: data.user.uid || cred.user.uid,
          email: data.user.email || cred.user.email || '',
          name: data.user.name || cred.user.displayName || 'OpsPilot User',
          avatarUrl: data.user.avatarUrl || cred.user.photoURL || '',
          role: data.organizations[0]?.role ?? 'ORG_ADMIN',
          mode: 'live',
        },
        data.organizations,
        data.pendingInvitations,
        data.preferences
      );
      addToast('Signed in successfully', 'Connected to your live PostgreSQL workspace.');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to complete sign-in.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="Connect Live Cloud Workspace"
      description="Sign in with Google to persist your organization in Cloud SQL PostgreSQL with real-time WebSocket updates."
      maxWidthClass="max-w-md"
    >
      <div className="space-y-5">
        <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#191E3A]/60 dark:text-slate-300">
          <p className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            Cryptographic Firebase ID token verification on every API route
          </p>
          <p className="flex items-center gap-2">
            <Database className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            Organization-isolated PostgreSQL storage in europe-west2
          </p>
          <p className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
            Short-lived tokens kept in memory only (never localStorage)
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGoogleSignIn()}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#635BFF] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#5248E5] disabled:opacity-60"
        >
          {loading ? 'Connecting workspace...' : 'Continue with Google'}
        </button>

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="w-full rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Continue exploring Demo Workspace
        </button>
      </div>
    </Modal>
  );
}
