import { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  Bell,
  CalendarCog,
  Inbox,
  LogOut,
  RefreshCw,
  Users,
  UsersRound,
} from 'lucide-react';
import { FestivalAnnouncement, SponsorRecord, TeamMemberRecord } from '../data/events';
import { EventWithCount } from '../hooks/useEvents';
import { AdminAuthGate, AdminStatus } from '../components/admin/AdminAuthGate';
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

type AdminTab = 'overview' | 'registrations' | 'events' | 'announcements' | 'cms' | 'inbox';

export function AdminPage() {
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [eventsData, setEventsData] = useState<EventWithUsers[]>([]);
  const [allEvents, setAllEvents] = useState<EventWithCount[]>([]);
  const [announcements, setAnnouncements] = useState<FestivalAnnouncement[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberRecord[]>([]);
  const [sponsors, setSponsors] = useState<SponsorRecord[]>([]);
  const [contacts, setContacts] = useState<ContactMessageRecord[]>([]);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/status');
      if (res.ok) {
        setStatus((await res.json()) as AdminStatus);
      }
    } catch {
      setStatus({ configured: true, mode: 'env' });
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleAuthExpired = useCallback(() => {
    setToken(null);
    setDataError('Session expired. Please sign in again.');
  }, []);

  const loadAllAdminData = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    setDataError(null);
    const headers = { Authorization: `Bearer ${token}` };

    try {
      const [ovRes, regRes, evRes, annRes, teamRes, spRes, inbRes] = await Promise.all([
        fetch('/api/admin/overview', { headers }),
        fetch('/api/admin/events-with-registrations', { headers }),
        fetch('/api/events'),
        fetch('/api/admin/announcements', { headers }),
        fetch('/api/admin/team', { headers }),
        fetch('/api/admin/sponsors', { headers }),
        fetch('/api/admin/contacts', { headers }),
      ]);

      if ([ovRes, regRes, annRes, teamRes, spRes, inbRes].some((r) => r.status === 401)) {
        handleAuthExpired();
        return;
      }

      if (ovRes.ok) setOverview((await ovRes.json()) as AdminOverviewData);
      if (regRes.ok) {
        const d = (await regRes.json()) as { events: EventWithUsers[] };
        setEventsData(d.events || []);
      }
      if (evRes.ok) {
        const d = (await evRes.json()) as { events: EventWithCount[] };
        setAllEvents(d.events || []);
      }
      if (annRes.ok) {
        const d = (await annRes.json()) as { announcements: FestivalAnnouncement[] };
        setAnnouncements(d.announcements || []);
      }
      if (teamRes.ok) {
        const d = (await teamRes.json()) as { members: TeamMemberRecord[] };
        setTeamMembers(d.members || []);
      }
      if (spRes.ok) {
        const d = (await spRes.json()) as { sponsors: SponsorRecord[] };
        setSponsors(d.sponsors || []);
      }
      if (inbRes.ok) {
        const d = (await inbRes.json()) as { messages: ContactMessageRecord[] };
        setContacts(d.messages || []);
      }
    } catch {
      setDataError('Network error while syncing organizer portal data.');
    } finally {
      setLoadingData(false);
    }
  }, [token, handleAuthExpired]);

  useEffect(() => {
    if (token) {
      loadAllAdminData();
    }
  }, [token, loadAllAdminData]);

  if (!token) {
    return (
      <AdminAuthGate
        status={status}
        onAuthenticated={(newToken) => {
          setDataError(null);
          setToken(newToken);
        }}
      />
    );
  }

  const tabs: { id: AdminTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'registrations', label: 'Registrations & Scoring', icon: Users },
    { id: 'events', label: 'Events CMS', icon: CalendarCog },
    { id: 'announcements', label: 'Announcements', icon: Bell },
    { id: 'cms', label: 'Team & Sponsors', icon: UsersRound },
    { id: 'inbox', label: `Inbox (${overview?.unreadContacts ?? 0})`, icon: Inbox },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/10">
        <div>
          <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
            AAKANKSHA 2027 · Organizer Command Center
          </p>
          <h1 className="font-display text-3xl font-extrabold text-white mt-1">
            Festival Management & Rosters
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Manage registrations, QR check-ins, judge scores, events, live announcements, team, sponsors, and contact messages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={loadAllAdminData}
            disabled={loadingData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/5 border border-white/15 rounded-xl hover:bg-white/10 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Sync All
          </button>
          <button
            type="button"
            onClick={() => setToken(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/5 border border-white/15 rounded-xl hover:bg-white/10"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white/5 border border-white/10 rounded-2xl">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 shadow-sm'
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

      {activeTab === 'registrations' && (
        <AdminRegistrationsTab
          token={token}
          eventsData={eventsData}
          onRefresh={loadAllAdminData}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}

      {activeTab === 'events' && (
        <AdminEventsTab
          token={token}
          events={allEvents}
          onRefresh={loadAllAdminData}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}

      {activeTab === 'announcements' && (
        <AdminAnnouncementsTab
          token={token}
          announcements={announcements}
          onRefresh={loadAllAdminData}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}

      {activeTab === 'cms' && (
        <AdminTeamSponsorsTab
          token={token}
          members={teamMembers}
          sponsors={sponsors}
          onRefresh={loadAllAdminData}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}

      {activeTab === 'inbox' && (
        <AdminInboxTab
          token={token}
          messages={contacts}
          onRefresh={loadAllAdminData}
          onAuthExpired={handleAuthExpired}
          onError={setDataError}
        />
      )}
    </div>
  );
}
