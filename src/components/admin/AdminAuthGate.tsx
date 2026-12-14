import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';

export interface AdminStatus {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
}

interface AdminAuthGateProps {
  status: AdminStatus | null;
  onAuthenticated: (token: string) => void;
}

export function AdminAuthGate({ status, onAuthenticated }: AdminAuthGateProps) {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setPasscode('');
      onAuthenticated(data.token);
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
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Could not save passcode.');
        return;
      }
      setPasscode('');
      setConfirmPasscode('');
      onAuthenticated(data.token);
    } catch {
      setAuthError('Network error while setting passcode.');
    } finally {
      setAuthLoading(false);
    }
  };

  const isUnclaimed = status?.mode === 'unclaimed';
  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="stage-glass border border-white/15 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <div className="w-11 h-11 rounded-xl bg-violet-500/20 border border-violet-400/30 flex items-center justify-center text-amber-300">
            {isUnclaimed ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            {isUnclaimed ? 'Set Organizer Passcode' : 'Organizer Command Center'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            {isUnclaimed
              ? 'First-time setup: claim this portal by setting an organizer passcode (minimum 8 characters).'
              : 'Enter the administrator passcode to manage events, registrations, scores, announcements, team, sponsors, and CSV exports.'}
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
              {isUnclaimed ? 'New Administrator Passcode' : 'Administrator Passcode'}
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
            className="w-full py-3 text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60 transition-all"
          >
            {authLoading
              ? 'Verifying...'
              : isUnclaimed
              ? 'Claim & Open Command Center'
              : 'Sign In to Command Center'}
          </button>
        </form>
      </div>
    </div>
  );
}
