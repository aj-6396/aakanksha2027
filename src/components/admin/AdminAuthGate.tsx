import { useEffect, useState, type FormEvent } from 'react';
import { Crown, Lock, ShieldCheck } from 'lucide-react';

export interface RoleConfigStatus {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
}

export interface AdminStatus {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  admin?: RoleConfigStatus;
  superadmin?: RoleConfigStatus;
}

export type PortalRole = 'admin' | 'superadmin';

interface AdminAuthGateProps {
  status: AdminStatus | null;
  initialRole?: PortalRole;
  onAuthenticated: (token: string, role: PortalRole) => void;
}

export function AdminAuthGate({
  status,
  initialRole = 'admin',
  onAuthenticated,
}: AdminAuthGateProps) {
  const [selectedRole, setSelectedRole] = useState<PortalRole>(initialRole);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    setSelectedRole(initialRole);
    setAuthError(null);
    setPasscode('');
    setConfirmPasscode('');
  }, [initialRole]);

  const roleStatus: RoleConfigStatus =
    selectedRole === 'superadmin'
      ? status?.superadmin || { configured: true, mode: 'env' }
      : status?.admin || { configured: status?.configured ?? true, mode: status?.mode ?? 'env' };

  const isUnclaimed = roleStatus.mode === 'unclaimed';

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: selectedRole, passcode }),
      });
      const data = (await res.json()) as { token?: string; role?: PortalRole; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setPasscode('');
      onAuthenticated(data.token, data.role || selectedRole);
    } catch {
      setAuthError('Network error while signing in.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleBootstrap = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcode.trim().length < 8) {
      setAuthError('Passcode must be at least 8 characters long.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: selectedRole, passcode }),
      });
      const data = (await res.json()) as { token?: string; role?: PortalRole; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Could not save passcode.');
        return;
      }
      setPasscode('');
      setConfirmPasscode('');
      onAuthenticated(data.token, data.role || selectedRole);
    } catch {
      setAuthError('Network error while setting passcode.');
    } finally {
      setAuthLoading(false);
    }
  };

  const isSuper = selectedRole === 'superadmin';
  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="stage-glass border border-white/15 rounded-2xl p-6 sm:p-8 space-y-6">
        {/* Portal Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-black/40 border border-white/10 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setSelectedRole('admin');
              setAuthError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-all inline-flex items-center justify-center gap-1.5 ${
              selectedRole === 'admin'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            Admin Panel
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedRole('superadmin');
              setAuthError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-all inline-flex items-center justify-center gap-1.5 ${
              selectedRole === 'superadmin'
                ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            Superadmin
          </button>
        </div>

        <div className="space-y-2">
          <div
            className={`w-11 h-11 rounded-xl border flex items-center justify-center ${
              isSuper
                ? 'bg-fuchsia-500/20 border-fuchsia-400/35 text-fuchsia-300'
                : 'bg-violet-500/20 border-violet-400/30 text-amber-300'
            }`}
          >
            {isUnclaimed ? (
              <ShieldCheck className="w-5 h-5" />
            ) : isSuper ? (
              <Crown className="w-5 h-5" />
            ) : (
              <Lock className="w-5 h-5" />
            )}
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            {isUnclaimed
              ? `Setup ${isSuper ? 'Superadmin' : 'Admin'} Passcode`
              : isSuper
              ? 'Superadmin Console'
              : 'Admin Panel'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            {isUnclaimed
              ? `First-time setup: claim the ${
                  isSuper ? 'Superadmin root console' : 'Coordinator Admin portal'
                } with a passcode (minimum 8 characters).`
              : isSuper
              ? 'Master festival control: bulk open/close all event forms, manage live frontend settings, team, sponsors, delete records, and rotate portal passcodes.'
              : 'Coordinator operations: open or close individual event forms, manage registrations, QR check-ins, judge scores, announcements, and helpdesk inquiries.'}
          </p>
        </div>

        {authError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-sm text-rose-200"
          >
            {authError}
          </div>
        )}

        <form onSubmit={isUnclaimed ? handleBootstrap : handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="admin-passcode" className="block text-xs font-semibold text-slate-300">
              {isUnclaimed
                ? `New ${isSuper ? 'Superadmin' : 'Admin'} Passcode`
                : `${isSuper ? 'Superadmin' : 'Admin'} Passcode`}
            </label>
            <input
              id="admin-passcode"
              type="password"
              required
              autoFocus
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter passcode"
              className={inputClass}
            />
          </div>

          {isUnclaimed && (
            <div className="space-y-1.5">
              <label
                htmlFor="admin-confirm-passcode"
                className="block text-xs font-semibold text-slate-300"
              >
                Confirm Passcode
              </label>
              <input
                id="admin-confirm-passcode"
                type="password"
                required
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                placeholder="Re-enter passcode"
                className={inputClass}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={authLoading}
            className={`w-full py-3 text-sm font-semibold rounded-xl hover:brightness-105 disabled:opacity-60 transition-all ${
              isSuper
                ? 'text-white bg-gradient-to-r from-violet-600 to-fuchsia-600'
                : 'text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300'
            }`}
          >
            {authLoading
              ? 'Verifying...'
              : isUnclaimed
              ? `Claim & Open ${isSuper ? 'Superadmin' : 'Admin'}`
              : `Sign In to ${isSuper ? 'Superadmin' : 'Admin'}`}
          </button>
        </form>
      </div>
    </div>
  );
}
