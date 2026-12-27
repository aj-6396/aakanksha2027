import { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  Bell,
  CalendarCog,
  Crown,
  Globe,
  Inbox,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Users,
  UsersRound,
} from 'lucide-react';
import { FestivalAnnouncement, SponsorRecord, TeamMemberRecord } from '../data/events';
import { EventWithCount } from '../hooks/useEvents';
import { DEFAULT_SITE_SETTINGS, SiteSettings } from '../hooks/useSiteSettings';
import { subscribeLiveTables } from '../lib/supabasePublic';
import {
  AdminAuthGate,
  AdminStatus,
  DEFAULT_ADMIN_PERMISSIONS,
  PortalRole,
} from '../components/admin/AdminAuthGate';
import { useOrganizerAuth } from '../context/OrganizerAuthContext';
import { AdminOverviewData, AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import {
  AdminRegistrationsTab,
  EventWithUsers,
} from '../components/admin/AdminRegistrationsTab';
import { AdminEventsTab } from '../components/admin/AdminEventsTab';
import {
  AdminAnnouncementsTab,
  AdminInboxTab,
  AdminTeamSponsorsTab,
  ContactMessageRecord,
} from '../components/admin/AdminCmsTabs';
import {
  AccountPasswordPanel,
  SuperadminSecurityTab,
  SuperadminSiteTab,
  SuperadminSystemData,
} from '../components/admin/SuperadminPanels';

type AdminTab =
  | 'overview'
  | 'site'
  | 'registrations'
  | 'events'
  | 'announcements'
  | 'cms'
  | 'inbox'
  | 'security'
  | 'account';

export function AdminPage({ initialRole = 'admin' }: { initialRole?: PortalRole }) {
  const { token, user: organizerUser, setSession, clearSession } = useOrganizerAuth();
  const [role, setRole] = useState<PortalRole>(organizerUser?.role || initialRole);
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>(
    organizerUser?.role === 'superadmin' ? 'site' : 'overview'
  );
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [eventsData, setEventsData] = useState<EventWithUsers[]>([]);
  const [allEvents, setAllEvents] = useState<EventWithCount[]>([]);
  const [announcements, setAnnouncements] = useState<FestivalAnnouncement[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberRecord[]>([]);
  const [sponsors, setSponsors] = useState<SponsorRecord[]>([]);
  const [contacts, setContacts] = useState<ContactMessageRecord[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [systemData, setSystemData] = useState<SuperadminSystemData | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/status');
      if (res.ok) {
        setStatus((await res.json()) as AdminStatus);
      }
    } catch {
      setStatus({ configured: false });
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleAuthExpired = useCallback(() => {
    clearSession();
    setDataError('Session expired or invalidated. Please sign in again.');
  }, [clearSession]);

  const loadAllAdminData = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      if (!token || !organizerUser) return;
      if (!silent) {
        setLoadingData(true);
      }
      setDataError(null);
      const headers = { Authorization: `Bearer ${token}` };
      const isSuper = organizerUser.role === 'superadmin';
      const perms = organizerUser.permissions || DEFAULT_ADMIN_PERMISSIONS;

      try {
        const ovPromise = fetch('/api/admin/overview', { headers });
        const regPromise =
          isSuper || perms.canViewRegistrations
            ? fetch('/api/admin/events-with-registrations', { headers })
            : Promise.resolve(null);
        const evPromise = fetch('/api/events');
        const annPromise =
          isSuper || perms.canManageAnnouncements
            ? fetch('/api/admin/announcements', { headers })
            : Promise.resolve(null);
        const teamPromise = isSuper ? fetch('/api/admin/team', { headers }) : Promise.resolve(null);
        const spPromise = isSuper ? fetch('/api/admin/sponsors', { headers }) : Promise.resolve(null);
        const inbPromise =
          isSuper || perms.canManageInbox
            ? fetch('/api/admin/contacts', { headers })
            : Promise.resolve(null);
        const setPromise = fetch('/api/settings');
        const sysPromise = isSuper ? fetch('/api/superadmin/system', { headers }) : Promise.resolve(null);

        const [ovRes, regRes, evRes, annRes, teamRes, spRes, inbRes, setRes, sysRes] =
          await Promise.all([
            ovPromise,
            regPromise,
            evPromise,
            annPromise,
            teamPromise,
            spPromise,
            inbPromise,
            setPromise,
            sysPromise,
          ]);

        if (
          [ovRes, regRes, annRes, teamRes, spRes, inbRes, sysRes].some(
            (r) => r && r.status === 401
          )
        ) {
          handleAuthExpired();
          return;
        }

        if (ovRes.ok) setOverview((await ovRes.json()) as AdminOverviewData);
        if (regRes && regRes.ok) {
          const d = (await regRes.json()) as { events: EventWithUsers[] };
          setEventsData(d.events || []);
        }
        if (evRes.ok) {
          const d = (await evRes.json()) as { events: EventWithCount[] };
          const rawEvents = d.events || [];
          const allowedCats = perms.allowedCategories || [];
          setAllEvents(
            isSuper || allowedCats.length === 0
              ? rawEvents
              : rawEvents.filter((ev) => allowedCats.includes(ev.category))
          );
        }
        if (annRes && annRes.ok) {
          const d = (await annRes.json()) as { announcements: FestivalAnnouncement[] };
          setAnnouncements(d.announcements || []);
        }
        if (teamRes && teamRes.ok) {
          const d = (await teamRes.json()) as { members: TeamMemberRecord[] };
          setTeamMembers(d.members || []);
        }
        if (spRes && spRes.ok) {
          const d = (await spRes.json()) as { sponsors: SponsorRecord[] };
          setSponsors(d.sponsors || []);
        }
        if (inbRes && inbRes.ok) {
          const d = (await inbRes.json()) as { messages: ContactMessageRecord[] };
          setContacts(d.messages || []);
        }
        if (setRes.ok) {
          const d = (await setRes.json()) as { settings?: SiteSettings };
          if (d.settings) setSiteSettings(d.settings);
        }
        if (sysRes && sysRes.ok) {
          setSystemData((await sysRes.json()) as SuperadminSystemData);
        }
      } catch {
        if (!silent) {
          setDataError('Network error while syncing organizer portal data.');
        }
      } finally {
        if (!silent) {
          setLoadingData(false);
        }
      }
    },
    [token, organizerUser, handleAuthExpired]
  );

  useEffect(() => {
    if (!token) return;
    loadAllAdminData();
    return subscribeLiveTables(
      [
        'events',
        'announcements',
        'team_members',
        'sponsors',
        'site_settings',
        'registrations',
        'contact_messages',
        'organizers',
      ],
      () => loadAllAdminData({ silent: true })
    );
  }, [token, loadAllAdminData]);

  if (!token || !organizerUser) {
    return (
      <AdminAuthGate
        status={status}
        onAuthenticated={(newToken, loggedInUser) => {
          setDataError(null);
          setRole(loggedInUser.role);
          setActiveTab(loggedInUser.role === 'superadmin' ? 'site' : 'overview');
          setSession(newToken, loggedInUser);
        }}
      />
    );
  }

  const isSuperadmin = role === 'superadmin';
  const perms = organizerUser.permissions || DEFAULT_ADMIN_PERMISSIONS;

  const tabs: {
    id: AdminTab;
    label: string;
    icon: typeof BarChart3;
    superOnly?: boolean;
    allowed?: boolean;
  }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3, allowed: true },
    { id: 'site', label: 'Site Controls & Bulk Gates', icon: Globe, superOnly: true },
    {
      id: 'registrations',
      label: 'Registrations & Scoring',
      icon: Users,
      allowed: perms.canViewRegistrations,
    },
    {
      id: 'events',
      label: isSuperadmin ? 'Events CMS' : 'Events & Toggle',
      icon: CalendarCog,
      allowed: perms.canToggleEvents,
    },
    {
      id: 'announcements',
      label: 'Announcements',
      icon: Bell,
      allowed: perms.canManageAnnouncements,
    },
    { id: 'cms', label: 'Team & Sponsors', icon: UsersRound, superOnly: true },
    {
      id: 'inbox',
      label: `Inbox (${overview?.unreadContacts ?? 0})`,
      icon: Inbox,
      allowed: perms.canManageInbox,
    },
    { id: 'security', label: 'Organizers & Audit', icon: ShieldCheck, superOnly: true },
    { id: 'account', label: 'Account', icon: KeyRound, allowed: true },
  ];

  const visibleTabs = tabs.filter((t) => (t.superOnly ? isSuperadmin : isSuperadmin || t.allowed !== false));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/10">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                isSuperadmin
                  ? 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/40'
                  : 'bg-amber-400/15 text-amber-300 border-amber-400/35'
              }`}
            >
              {isSuperadmin && <Crown className="w-3 h-3" />}
              {isSuperadmin ? 'Superadmin Console' : 'Admin Panel'}
            </span>
            <span className="text-xs text-slate-400">
              {organizerUser.fullName || organizerUser.email} ({organizerUser.email})
              {!isSuperadmin && perms.allowedCategories.length > 0 && (
                <span className="ml-2 text-amber-300">
                  · Wings: {perms.allowedCategories.join(', ')}
                </span>
              )}
            </span>
          </div>
          <h1 className="font-display text-3xl font-extrabold text-white mt-2">
            {isSuperadmin ? 'Master Festival Control Center' : 'Coordinator Operations Desk'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            {isSuperadmin
              ? 'Full authority: bulk open/close registrations, live frontend site settings, team & sponsors CMS, record deletion, organizer accounts, and audit logs.'
              : 'Coordinator desk: open or close individual event forms, mark attendance, record judge scores, post notices, and answer inquiries.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              loadStatus();
              loadAllAdminData();
            }}
            disabled={loadingData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/5 border border-white/15 rounded-xl hover:bg-white/10 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Sync All
          </button>
          <button
            type="button"
            onClick={clearSession}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/5 border border-white/15 rounded-xl hover:bg-white/10"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex sm:flex-wrap items-center gap-1.5 p-1.5 bg-white/5 border border-white/10 rounded-2xl overflow-x-auto no-scrollbar">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap ${
                active
                  ? isSuperadmin
                    ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-sm'
                    : 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {dataError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-sm text-rose-200"
        >
          {dataError}
        </div>
      )}

      {activeTab === 'overview' && <AdminOverviewTab overview={overview} />}

      {activeTab === 'site' && isSuperadmin && (
        <SuperadminSiteTab
          token={token}
          settings={siteSettings}
          systemData={systemData}
          onRefresh={() => {
            loadStatus();
            loadAllAdminData();
          }}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}

      {activeTab === 'registrations' && (
        <AdminRegistrationsTab
          token={token}
          eventsData={eventsData}
          isSuperadmin={isSuperadmin}
          onRefresh={loadAllAdminData}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}

      {activeTab === 'events' && (
        <AdminEventsTab
          token={token}
          events={allEvents}
          isSuperadmin={isSuperadmin}
          onRefresh={loadAllAdminData}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}

      {activeTab === 'announcements' && (
        <AdminAnnouncementsTab
          token={token}
          announcements={announcements}
          isSuperadmin={isSuperadmin}
          onRefresh={loadAllAdminData}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}

      {activeTab === 'cms' && isSuperadmin && (
        <AdminTeamSponsorsTab
          token={token}
          members={teamMembers}
          sponsors={sponsors}
          isSuperadmin={isSuperadmin}
          onRefresh={loadAllAdminData}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}

      {activeTab === 'inbox' && (
        <AdminInboxTab
          token={token}
          messages={contacts}
          isSuperadmin={isSuperadmin}
          onRefresh={loadAllAdminData}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}

      {activeTab === 'security' && isSuperadmin && (
        <SuperadminSecurityTab
          token={token}
          currentUserId={organizerUser.userId}
          systemData={systemData}
          onRefresh={() => {
            loadStatus();
            loadAllAdminData();
          }}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}

      {activeTab === 'account' && (
        <AccountPasswordPanel
          token={token}
          userEmail={organizerUser.email}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
          onSignedOut={() => {
            clearSession();
            setDataError('Password changed. Active sessions were ended — please sign in with your new password.');
          }}
        />
      )}
    </div>
  );
}
