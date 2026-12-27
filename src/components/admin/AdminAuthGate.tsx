import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, KeyRound, Lock, Mail } from 'lucide-react';
import { TurnstileWidget } from '../TurnstileWidget';

export type PortalRole = 'admin' | 'superadmin';

export interface OrganizerPermissions {
  canViewRegistrations: boolean;
  canExportCsv: boolean;
  canEditAttendanceScore: boolean;
  canToggleEvents: boolean;
  canManageAnnouncements: boolean;
  canManageInbox: boolean;
  allowedCategories: string[];
}

export const DEFAULT_ADMIN_PERMISSIONS: OrganizerPermissions = {
  canViewRegistrations: true,
  canExportCsv: true,
  canEditAttendanceScore: true,
  canToggleEvents: true,
  canManageAnnouncements: true,
  canManageInbox: true,
  allowedCategories: [],
};

export interface OrganizerProfile {
  userId: string;
  email: string;
  fullName: string;
  role: PortalRole;
  disabled?: boolean;
  permissions?: OrganizerPermissions;
}

export interface AdminStatus {
  configured: boolean;
  missingConfig?: string[];
  hasSuperadmin?: boolean;
  turnstileSiteKey?: string;
}

interface AdminAuthGateProps {
  status: AdminStatus | null;
  onAuthenticated: (token: string, user: OrganizerProfile) => void;
}

/**
 * Organizer sign-in and invitation acceptance gate backed by individual
 * Supabase Auth organizer accounts and Cloudflare Turnstile.
 */
export function AdminAuthGate({ status, onAuthenticated }: AdminAuthGateProps) {
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [confirmInvitePassword, setConfirmInvitePassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    const rawHash = window.location.hash.replace(/^#/, '');
    if (!rawHash) return;
    const params = new URLSearchParams(rawHash);
    const accessToken = params.get('access_token');
    const tokenType = params.get('type');
    if (accessToken && (tokenType === 'invite' || tokenType === 'recovery' || tokenType === 'magiclink')) {
      setInviteToken(accessToken);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);

    if (!turnstileToken) {
      setAuthError('Please complete the human verification check before signing in.');
      return;
    }

    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, turnstileToken }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: OrganizerProfile;
        error?: string;
      };
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      if (!res.ok || !data.token || !data.user) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setPassword('');
      onAuthenticated(data.token, data.user);
    } catch {
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      setAuthError('Network error while signing in.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAcceptInvite = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);

    if (!inviteToken) return;
    if (invitePassword.trim().length < 10) {
      setAuthError('Password must be at least 10 characters long.');
      return;
    }
    if (invitePassword !== confirmInvitePassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    if (!turnstileToken) {
      setAuthError('Please complete the human verification check first.');
      return;
    }

    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken: inviteToken,
          password: invitePassword,
          turnstileToken,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; email?: string; message?: string; error?: string };
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      if (!res.ok || !data.ok) {
        setAuthError(data.error || 'Unable to activate organizer account.');
        return;
      }
      setInviteToken(null);
      setInvitePassword('');
      setConfirmInvitePassword('');
      if (data.email) setEmail(data.email);
      setAuthSuccess(data.message || 'Password set. You may now sign in.');
    } catch {
      setTurnstileToken('');
      setTurnstileResetSignal((k) => k + 1);
      setAuthError('Network error while activating invite.');
    } finally {
      setAuthLoading(false);
    }
  };

  const isConfigured = status?.configured ?? true;
  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="stage-glass border border-white/15 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <div className="w-11 h-11 rounded-xl border bg-violet-500/20 border-violet-400/30 text-amber-300 flex items-center justify-center">
            {inviteToken ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            {inviteToken ? 'Set Organizer Password' : 'Organizer Sign In'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            {inviteToken
              ? 'Complete your organizer invitation by choosing a strong personal password (minimum 10 characters).'
              : 'Sign in with your individual organizer account to open or close event forms, manage registrations, mark attendance, record scores, and handle inquiries.'}
          </p>
        </div>

        {!isConfigured && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200 space-y-1"
          >
            <p className="font-semibold inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" /> Server Configuration Required
            </p>
            <p>
              Sign-in is disabled until required environment variables are set:{' '}
              {(status?.missingConfig || []).join(', ') || 'Supabase / SESSION_SECRET / Turnstile'}.
            </p>
          </div>
        )}

        {isConfigured && status?.hasSuperadmin === false && !inviteToken && (
          <div className="p-3.5 rounded-xl bg-amber-400/10 border border-amber-400/30 text-xs text-amber-200 leading-relaxed">
            No active Superadmin organizer exists yet. Create the initial Superadmin locally via{' '}
            <code className="font-mono text-amber-300">npm run create-superadmin</code>.
          </div>
        )}

        {authSuccess && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{authSuccess}</span>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-sm text-rose-200"
          >
            {authError}
          </div>
        )}

        {inviteToken ? (
          <form onSubmit={handleAcceptInvite} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="invite-password" className="block text-xs font-semibold text-slate-300">
                New Password (min 10 chars)
              </label>
              <input
                id="invite-password"
                type="password"
                required
                minLength={10}
                maxLength={128}
                value={invitePassword}
                onChange={(e) => setInvitePassword(e.target.value)}
                placeholder="Choose a strong password"
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="invite-confirm" className="block text-xs font-semibold text-slate-300">
                Confirm New Password
              </label>
              <input
                id="invite-confirm"
                type="password"
                required
                minLength={10}
                maxLength={128}
                value={confirmInvitePassword}
                onChange={(e) => setConfirmInvitePassword(e.target.value)}
                placeholder="Re-enter password"
                className={inputClass}
              />
            </div>

            <TurnstileWidget
              onTokenChange={setTurnstileToken}
              resetSignal={turnstileResetSignal}
            />

            <button
              type="submit"
              disabled={authLoading || !isConfigured || !turnstileToken}
              className="w-full py-3 text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60 transition-all"
            >
              {authLoading ? 'Activating Account...' : 'Activate Organizer Account'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="organizer-email" className="block text-xs font-semibold text-slate-300">
                Organizer Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="organizer-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="coordinator@bhu.ac.in"
                  className={`${inputClass} pl-10`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="organizer-password" className="block text-xs font-semibold text-slate-300">
                Password
              </label>
              <input
                id="organizer-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className={inputClass}
              />
            </div>

            <TurnstileWidget
              onTokenChange={setTurnstileToken}
              resetSignal={turnstileResetSignal}
            />

            <button
              type="submit"
              disabled={authLoading || !isConfigured || !turnstileToken}
              className="w-full py-3 text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60 transition-all"
            >
              {authLoading ? 'Signing In...' : 'Sign In to Organizer Console'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
