import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Database,
  Globe,
  KeyRound,
  Lock,
  Power,
  RefreshCw,
  Save,
  ShieldAlert,
  Unlock,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { EVENT_CATEGORIES } from '../../data/events';
import { SiteSettings } from '../../hooks/useSiteSettings';
import type { OrganizerProfile } from './AdminAuthGate';

export interface SuperadminSystemData {
  counts: {
    events: number;
    openEvents: number;
    closedEvents: number;
    registrations: number;
    announcements: number;
    teamMembers: number;
    sponsors: number;
    contacts: number;
  };
  wingBreakdown: { category: string; total: number; open: number }[];
}

interface SuperadminTabBaseProps {
  token: string;
  onRefresh: () => void;
  onAuthExpired: () => void;
  onError: (msg: string | null) => void;
}

export function SuperadminSiteTab({
  token,
  settings,
  systemData,
  onRefresh,
  onAuthExpired,
  onError,
}: SuperadminTabBaseProps & {
  settings: SiteSettings;
  systemData: SuperadminSystemData | null;
}) {
  const [datesBadge, setDatesBadge] = useState(settings.datesBadge);
  const [heroTagline, setHeroTagline] = useState(settings.heroTagline);
  const [scheduleSubtitle, setScheduleSubtitle] = useState(settings.scheduleSubtitle);
  const [registrationBanner, setRegistrationBanner] = useState(settings.registrationBanner);
  const [showRegistrationBanner, setShowRegistrationBanner] = useState(settings.showRegistrationBanner);
  const [brochureUrl, setBrochureUrl] = useState(settings.brochureUrl);
  const [contactEmail, setContactEmail] = useState(settings.contactEmail);
  const [contactPhones, setContactPhones] = useState(settings.contactPhones);

  const [savingSettings, setSavingSettings] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  useEffect(() => {
    setDatesBadge(settings.datesBadge);
    setHeroTagline(settings.heroTagline);
    setScheduleSubtitle(settings.scheduleSubtitle);
    setRegistrationBanner(settings.registrationBanner);
    setShowRegistrationBanner(settings.showRegistrationBanner);
    setBrochureUrl(settings.brochureUrl);
    setContactEmail(settings.contactEmail);
    setContactPhones(settings.contactPhones);
  }, [settings]);

  const bulkToggle = async (registrationOpen: boolean, category = 'all') => {
    const key = `${category}-${registrationOpen ? 'open' : 'close'}`;
    setTogglingKey(key);
    onError(null);
    setSavedMsg(null);
    try {
      const res = await fetch('/api/superadmin/events/bulk-toggle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ registrationOpen, category }),
      });
      if (res.status === 401) return onAuthExpired();
      const data = (await res.json()) as { updatedCount?: number; error?: string };
      if (!res.ok) return onError(data.error || 'Could not toggle events.');
      setSavedMsg(
        `${registrationOpen ? 'Opened' : 'Closed'} registrations for ${data.updatedCount ?? 0} ${
          category === 'all' ? 'festival' : category
        } event(s).`
      );
      onRefresh();
    } finally {
      setTogglingKey(null);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    onError(null);
    setSavedMsg(null);
    try {
      const res = await fetch('/api/superadmin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          datesBadge,
          heroTagline,
          scheduleSubtitle,
          registrationBanner,
          showRegistrationBanner,
          brochureUrl,
          contactEmail,
          contactPhones,
        }),
      });
      if (res.status === 401) return onAuthExpired();
      const data = (await res.json()) as { error?: string };
      if (!res.ok) return onError(data.error || 'Could not save site settings.');
      setSavedMsg('Live frontend site settings saved and published.');
      onRefresh();
    } finally {
      setSavingSettings(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
    <div className="space-y-8">
      {savedMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-sm text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {savedMsg}
        </div>
      )}

      {/* Bulk Registration Gate */}
      <div className="stage-glass rounded-2xl border border-violet-400/30 p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-violet-300 uppercase tracking-wider inline-flex items-center gap-1.5">
              <Power className="w-3.5 h-3.5" /> Master Registration Gate
            </p>
            <h2 className="font-display text-xl font-bold text-white">
              Bulk Open / Close Competition Forms
            </h2>
            <p className="text-xs text-slate-400">
              Currently{' '}
              <span className="text-amber-300 font-semibold">
                {systemData?.counts.openEvents ?? 0} of {systemData?.counts.events ?? 49}
              </span>{' '}
              events are open for public registration. You can also toggle individual competitions inside Events CMS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={togglingKey !== null}
              onClick={() => bulkToggle(true, 'all')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-200 bg-emerald-500/15 border border-emerald-400/35 rounded-xl hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Unlock className="w-3.5 h-3.5" />
              Open All Events
            </button>
            <button
              type="button"
              disabled={togglingKey !== null}
              onClick={() => bulkToggle(false, 'all')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-rose-200 bg-rose-500/15 border border-rose-400/35 rounded-xl hover:bg-rose-500/25 disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              Close All Events
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-white/10">
          {EVENT_CATEGORIES.map((cat) => {
            const stat = systemData?.wingBreakdown.find((w) => w.category === cat.name);
            const openCount = stat?.open ?? 0;
            const totalCount = stat?.total ?? 0;
            return (
              <div
                key={cat.slug}
                className="rounded-xl border border-white/10 bg-black/30 p-3.5 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="font-display text-sm font-bold text-white">{cat.name}</p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {openCount}/{totalCount} Open
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={togglingKey !== null}
                    onClick={() => bulkToggle(true, cat.name)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 rounded-lg hover:bg-emerald-500/20 disabled:opacity-50"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    disabled={togglingKey !== null}
                    onClick={() => bulkToggle(false, cat.name)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-lg hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Frontend Site Configuration Form */}
      <form
        onSubmit={handleSaveSettings}
        className="stage-glass rounded-2xl border border-white/15 p-6 space-y-5"
      >
        <div className="space-y-1">
          <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" /> Live Site & Frontend Controls
          </p>
          <h2 className="font-display text-xl font-bold text-white">
            Festival Dates, Banners, Brochure & Contact Details
          </h2>
          <p className="text-xs text-slate-400">
            Changes saved here immediately update the public Homepage, Events Directory, Registration pages, Contact page, and Footer.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              Festival Dates Badge (Hero Pill)
            </label>
            <input
              type="text"
              required
              value={datesBadge}
              onChange={(e) => setDatesBadge(e.target.value)}
              placeholder="e.g. Dates To Be Announced"
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              Hero Tagline
            </label>
            <input
              type="text"
              required
              value={heroTagline}
              onChange={(e) => setHeroTagline(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className="block text-xs font-semibold text-slate-300">
              Schedule Section Subtitle (Homepage)
            </label>
            <input
              type="text"
              value={scheduleSubtitle}
              onChange={(e) => setScheduleSubtitle(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-300">
                Global Registration Notice Banner (shown on Events Directory)
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showRegistrationBanner}
                  onChange={(e) => setShowRegistrationBanner(e.target.checked)}
                  className="h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400"
                />
                Show Banner Publicly
              </label>
            </div>
            <textarea
              rows={2}
              value={registrationBanner}
              onChange={(e) => setRegistrationBanner(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              Official Brochure PDF URL
            </label>
            <input
              type="text"
              value={brochureUrl}
              onChange={(e) => setBrochureUrl(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              Official Contact Email
            </label>
            <input
              type="email"
              required
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className="block text-xs font-semibold text-slate-300">
              Coordinator Helpline Numbers (Footer & Contact Page)
            </label>
            <input
              type="text"
              value={contactPhones}
              onChange={(e) => setContactPhones(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingSettings}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {savingSettings ? 'Publishing Settings...' : 'Save & Publish Frontend Settings'}
        </button>
      </form>
    </div>
  );
}

export interface OrganizerAccountRow extends OrganizerProfile {
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: number;
  actorUserId: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  ipAddress: string;
  createdAt: string;
}

export function AccountPasswordPanel({
  token,
  userEmail,
  onAuthExpired,
  onError,
  onSignedOut,
}: {
  token: string;
  userEmail: string;
  onAuthExpired: () => void;
  onError: (msg: string | null) => void;
  onSignedOut: (message: string) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    onError(null);
    if (newPassword.trim().length < 10) {
      onError('New password must be at least 10 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onError('New passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/account/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.status === 401 && currentPassword === '') return onAuthExpired();
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        onError(data.error || 'Could not update password.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onSignedOut(data.message || 'Password updated and sessions ended. Please sign in again.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-lg stage-glass rounded-2xl border border-white/10 p-6 space-y-4"
    >
      <div className="space-y-1">
        <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider inline-flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5" /> Account Security
        </p>
        <h2 className="font-display text-xl font-bold text-white">Change Your Password</h2>
        <p className="text-xs text-slate-400">
          Signed in as <span className="text-white font-medium">{userEmail}</span>. Changing your password invalidates all active sessions across browsers.
        </p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="cur-pw" className="block text-xs font-semibold text-slate-300">
          Current Password
        </label>
        <input
          id="cur-pw"
          type="password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className={inputClass}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="new-pw" className="block text-xs font-semibold text-slate-300">
          New Password (10–128 characters)
        </label>
        <input
          id="new-pw"
          type="password"
          required
          minLength={10}
          maxLength={128}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className={inputClass}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="conf-pw" className="block text-xs font-semibold text-slate-300">
          Confirm New Password
        </label>
        <input
          id="conf-pw"
          type="password"
          required
          minLength={10}
          maxLength={128}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className={inputClass}
        />
      </div>

      <button
        type="submit"
        disabled={saving}
        className="w-full py-2.5 text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60"
      >
        {saving ? 'Updating Password...' : 'Update Password & End Sessions'}
      </button>
    </form>
  );
}

export function SuperadminSecurityTab({
  token,
  currentUserId,
  systemData,
  onRefresh,
  onAuthExpired,
  onError,
}: SuperadminTabBaseProps & {
  currentUserId: string;
  systemData: SuperadminSystemData | null;
}) {
  const [organizers, setOrganizers] = useState<OrganizerAccountRow[]>([]);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'superadmin'>('admin');
  const [inviting, setInviting] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [updatingOrgId, setUpdatingOrgId] = useState<string | null>(null);

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [logPage, setLogPage] = useState(1);
  const [logTotal, setLogTotal] = useState(0);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const logLimit = 25;

  const loadSecurityData = useCallback(
    async (pageNum: number) => {
      setLoadingLogs(true);
      const headers = { Authorization: `Bearer ${token}` };
      try {
        const [orgRes, logRes] = await Promise.all([
          fetch('/api/superadmin/organizers', { headers }),
          fetch(`/api/superadmin/audit-logs?page=${pageNum}&limit=${logLimit}`, { headers }),
        ]);
        if (orgRes.status === 401 || logRes.status === 401) {
          onAuthExpired();
          return;
        }
        if (orgRes.ok) {
          const d = (await orgRes.json()) as { organizers?: OrganizerAccountRow[] };
          setOrganizers(d.organizers || []);
        }
        if (logRes.ok) {
          const d = (await logRes.json()) as { logs?: AuditLogEntry[]; total?: number };
          setLogs(d.logs || []);
          setLogTotal(d.total ?? 0);
        }
      } finally {
        setLoadingLogs(false);
      }
    },
    [token, onAuthExpired]
  );

  useEffect(() => {
    loadSecurityData(logPage);
  }, [loadSecurityData, logPage]);

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    onError(null);
    setActionMsg(null);
    setInviting(true);
    try {
      const res = await fetch('/api/superadmin/organizers/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ fullName: inviteName, email: inviteEmail, role: inviteRole }),
      });
      if (res.status === 401) return onAuthExpired();
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) return onError(data.error || 'Could not send organizer invite.');
      setInviteName('');
      setInviteEmail('');
      setInviteRole('admin');
      setActionMsg(data.message || 'Organizer invitation sent.');
      await loadSecurityData(logPage);
      onRefresh();
    } finally {
      setInviting(false);
    }
  };

  const handleOrganizerUpdate = async (
    userId: string,
    patch: { disabled?: boolean; role?: 'admin' | 'superadmin' }
  ) => {
    onError(null);
    setActionMsg(null);
    setUpdatingOrgId(userId);
    try {
      const res = await fetch(`/api/superadmin/organizers/${userId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      if (res.status === 401) return onAuthExpired();
      const data = (await res.json()) as { organizer?: OrganizerAccountRow; error?: string };
      if (!res.ok) return onError(data.error || 'Could not update organizer.');
      setActionMsg('Organizer permissions updated and active sessions refreshed.');
      await loadSecurityData(logPage);
    } finally {
      setUpdatingOrgId(null);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  const totalLogPages = Math.max(1, Math.ceil(logTotal / logLimit));

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Database Inventory */}
        <div className="stage-glass rounded-2xl border border-white/10 p-6 space-y-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-violet-300 uppercase tracking-wider inline-flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5" /> Supabase System Diagnostics
            </p>
            <h2 className="font-display text-xl font-bold text-white">Live Database Inventory</h2>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            {[
              { label: 'Total Events', value: systemData?.counts.events ?? 0 },
              {
                label: 'Open / Closed',
                value: `${systemData?.counts.openEvents ?? 0} / ${systemData?.counts.closedEvents ?? 0}`,
              },
              { label: 'Registrations', value: systemData?.counts.registrations ?? 0 },
              { label: 'Announcements', value: systemData?.counts.announcements ?? 0 },
              { label: 'Team Members', value: systemData?.counts.teamMembers ?? 0 },
              { label: 'Sponsors', value: systemData?.counts.sponsors ?? 0 },
              { label: 'Contact Messages', value: systemData?.counts.contacts ?? 0 },
              { label: 'Organizer Accounts', value: organizers.length },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-white/10 bg-black/35 p-3.5 space-y-1"
              >
                <p className="text-slate-400">{item.label}</p>
                <p className="font-display text-lg font-bold text-white tabular-nums">{item.value}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Invite Organizer */}
        <form
          onSubmit={handleInvite}
          className="stage-glass rounded-2xl border border-amber-400/25 p-6 space-y-4"
        >
          <div className="space-y-1">
            <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider inline-flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" /> Individual Organizer Accounts
            </p>
            <h2 className="font-display text-xl font-bold text-white">Invite Organizer</h2>
            <p className="text-xs text-slate-400">
              Send a Supabase invite link so the coordinator sets their own password. Requires custom SMTP in Supabase Auth settings.
            </p>
          </div>

          {actionMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {actionMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="inv-name" className="block text-xs font-semibold text-slate-300">
                Full Name *
              </label>
              <input
                id="inv-name"
                type="text"
                required
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="e.g., Rohan Raj"
                className={inputClass}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="inv-role" className="block text-xs font-semibold text-slate-300">
                Role
              </label>
              <select
                id="inv-role"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'admin' | 'superadmin')}
                className="w-full px-3.5 py-2.5 text-sm bg-[#0D0E1B] border border-white/15 rounded-xl text-white"
              >
                <option value="admin">Admin (Coordinator)</option>
                <option value="superadmin">Superadmin (Full Access)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="inv-email" className="block text-xs font-semibold text-slate-300">
              Organizer Email *
            </label>
            <input
              id="inv-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="coordinator@bhu.ac.in"
              className={inputClass}
            />
          </div>

          <div className="p-3 rounded-xl bg-amber-400/5 border border-amber-400/20 text-[11px] text-amber-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <span>
              Disabling an organizer or changing their role immediately terminates their active sessions.
            </span>
          </div>

          <button
            type="submit"
            disabled={inviting}
            className="w-full py-2.5 text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60"
          >
            {inviting ? 'Sending Supabase Invite...' : 'Send Invite Email'}
          </button>
        </form>
      </div>

      {/* Organizer Accounts Roster */}
      <div className="stage-glass rounded-2xl border border-white/10 p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-white">
            Organizer Accounts ({organizers.length})
          </h3>
          <button
            type="button"
            onClick={() => loadSecurityData(logPage)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-white/5 border border-white/15 rounded-lg hover:bg-white/10"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        <div className="space-y-2.5">
          {organizers.map((org) => {
            const isSelf = org.userId === currentUserId;
            const busy = updatingOrgId === org.userId;
            return (
              <div
                key={org.userId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#0D0E1B] border border-white/10"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {org.fullName || org.email}{' '}
                    {isSelf && <span className="text-[11px] text-amber-300 font-normal">(You)</span>}
                  </p>
                  <p className="text-xs text-slate-400 truncate">{org.email}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      org.disabled
                        ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                    }`}
                  >
                    {org.disabled ? 'Disabled' : 'Active'}
                  </span>

                  <select
                    aria-label={`Role for ${org.email}`}
                    disabled={isSelf || busy}
                    value={org.role}
                    onChange={(e) =>
                      handleOrganizerUpdate(org.userId, {
                        role: e.target.value as 'admin' | 'superadmin',
                      })
                    }
                    className="px-2.5 py-1.5 text-xs bg-black/50 border border-white/15 rounded-lg text-white disabled:opacity-50"
                  >
                    <option value="admin">admin</option>
                    <option value="superadmin">superadmin</option>
                  </select>

                  <button
                    type="button"
                    disabled={isSelf || busy}
                    onClick={() =>
                      handleOrganizerUpdate(org.userId, { disabled: !org.disabled })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors disabled:opacity-40 ${
                      org.disabled
                        ? 'text-emerald-200 bg-emerald-500/15 border-emerald-400/35 hover:bg-emerald-500/25'
                        : 'text-rose-200 bg-rose-500/15 border-rose-400/35 hover:bg-rose-500/25'
                    }`}
                  >
                    {org.disabled ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" /> Re-enable
                      </>
                    ) : (
                      <>
                        <UserX className="w-3.5 h-3.5" /> Disable
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
          {organizers.length === 0 && (
            <p className="text-xs text-slate-400">No organizer accounts found.</p>
          )}
        </div>
      </div>

      {/* Audit Log Viewer */}
      <div className="stage-glass rounded-2xl border border-white/10 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-violet-300 uppercase tracking-wider inline-flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5" /> Superadmin Audit Trail
            </p>
            <h3 className="font-display text-lg font-bold text-white">
              Recorded Organizer Actions ({logTotal})
            </h3>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={logPage <= 1 || loadingLogs}
              onClick={() => setLogPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 text-slate-200 disabled:opacity-40"
            >
              Prev
            </button>
            <span className="text-slate-400 tabular-nums">
              Page {logPage} / {totalLogPages}
            </span>
            <button
              type="button"
              disabled={logPage >= totalLogPages || loadingLogs}
              onClick={() => setLogPage((p) => Math.min(totalLogPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 text-slate-200 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>

        <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
          {logs.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-white/10 bg-[#0D0E1B] px-4 py-3 text-xs space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 font-mono font-semibold">
                    {entry.action}
                  </span>
                  <span className="text-white font-medium">{entry.actorEmail}</span>
                  <span className="text-slate-400">({entry.actorRole})</span>
                </div>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {new Date(entry.createdAt).toLocaleString()}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Target: <span className="text-slate-200 font-mono">{entry.targetType}:{entry.targetId || '—'}</span> · IP: <span className="font-mono">{entry.ipAddress || 'unknown'}</span>
              </p>
            </div>
          ))}
          {logs.length === 0 && !loadingLogs && (
            <p className="text-xs text-slate-400">No audit log events recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
