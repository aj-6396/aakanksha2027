import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Database,
  Globe,
  KeyRound,
  Lock,
  Power,
  Save,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import { EVENT_CATEGORIES } from '../../data/events';
import { SiteSettings } from '../../hooks/useSiteSettings';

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

export function SuperadminSecurityTab({
  token,
  systemData,
  authModes,
  onRefresh,
  onAuthExpired,
  onError,
}: SuperadminTabBaseProps & {
  systemData: SuperadminSystemData | null;
  authModes: { adminMode?: string; superadminMode?: string };
}) {
  const [targetRole, setTargetRole] = useState<'admin' | 'superadmin'>('admin');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleUpdatePasscode = async (e: FormEvent) => {
    e.preventDefault();
    onError(null);
    setSuccessMsg(null);
    if (newPasscode.trim().length < 8) {
      onError('New passcode must be at least 8 characters long.');
      return;
    }
    if (newPasscode !== confirmPasscode) {
      onError('Passcodes do not match.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/superadmin/security/passcode', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ targetRole, newPasscode }),
      });
      if (res.status === 401) return onAuthExpired();
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) return onError(data.error || 'Could not update passcode.');
      setNewPasscode('');
      setConfirmPasscode('');
      setSuccessMsg(data.message || 'Passcode updated.');
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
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
            { label: 'Open / Closed', value: `${systemData?.counts.openEvents ?? 0} / ${systemData?.counts.closedEvents ?? 0}` },
            { label: 'Registrations', value: systemData?.counts.registrations ?? 0 },
            { label: 'Announcements', value: systemData?.counts.announcements ?? 0 },
            { label: 'Team Members', value: systemData?.counts.teamMembers ?? 0 },
            { label: 'Sponsors', value: systemData?.counts.sponsors ?? 0 },
            { label: 'Contact Messages', value: systemData?.counts.contacts ?? 0 },
            { label: 'Admin / Superadmin', value: `${authModes.adminMode ?? '—'} / ${authModes.superadminMode ?? '—'}` },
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

      {/* Role Credential Rotation */}
      <form
        onSubmit={handleUpdatePasscode}
        className="stage-glass rounded-2xl border border-amber-400/25 p-6 space-y-4"
      >
        <div className="space-y-1">
          <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider inline-flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5" /> Credential Governance
          </p>
          <h2 className="font-display text-xl font-bold text-white">
            Set or Rotate Portal Passcodes
          </h2>
          <p className="text-xs text-slate-400">
            Configure the Coordinator Admin passcode or rotate your Superadmin passcode without touching backend files.
          </p>
        </div>

        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {successMsg}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-300">Target Portal Role</label>
          <select
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value as 'admin' | 'superadmin')}
            className="w-full px-3.5 py-2.5 text-sm bg-[#0D0E1B] border border-white/15 rounded-xl text-white"
          >
            <option value="admin">Admin Portal (Coordinators)</option>
            <option value="superadmin">Superadmin Console (Root)</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-300">
            New Passcode (min 8 chars)
          </label>
          <input
            type="password"
            required
            value={newPasscode}
            onChange={(e) => setNewPasscode(e.target.value)}
            placeholder="Enter new passcode"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-300">Confirm New Passcode</label>
          <input
            type="password"
            required
            value={confirmPasscode}
            onChange={(e) => setConfirmPasscode(e.target.value)}
            placeholder="Re-enter passcode"
            className={inputClass}
          />
        </div>

        <div className="p-3 rounded-xl bg-amber-400/5 border border-amber-400/20 text-[11px] text-amber-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <span>
            Admins can manage day-to-day check-ins, scores, individual event Open/Close toggles, announcements, and inquiries — while only Superadmin can bulk-toggle events, edit live site settings/team/sponsors, delete records, or rotate passcodes.
          </span>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-yellow-300 rounded-xl hover:brightness-105 disabled:opacity-60"
        >
          {saving ? 'Updating...' : `Save ${targetRole === 'superadmin' ? 'Superadmin' : 'Admin'} Passcode`}
        </button>
      </form>
    </div>
  );
}
