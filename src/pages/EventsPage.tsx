import { useState, useMemo, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Clock,
  FileText,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Search,
  Unlock,
} from 'lucide-react';
import { EVENT_CATEGORIES, type FestivalEvent } from '../data/events';
import { useEvents } from '../hooks/useEvents';
import { useSiteSettings } from '../hooks/useSiteSettings';
import { SafeImage } from '../components/SafeImage';
import { useOrganizerAuth } from '../context/OrganizerAuthContext';
import { EventEditModal, SiteSettingsEditModal } from '../components/InlineEditModals';
import { notifyLiveDataChanged } from '../lib/supabasePublic';
import { SaveToScheduleButton } from '../components/SaveToScheduleButton';
import { useMySchedule } from '../lib/mySchedule';

export function EventsPage() {
  const { categorySlug } = useParams<{ categorySlug?: string }>();
  const initialCat = useMemo(() => {
    if (!categorySlug) return 'All';
    const found = EVENT_CATEGORIES.find((c) => c.slug === categorySlug);
    return found ? found.name : 'All';
  }, [categorySlug]);

  const { events } = useEvents();
  const { settings } = useSiteSettings();
  const { token, editMode, clearSession } = useOrganizerAuth();
  const [category, setCategory] = useState<string>(initialCat);
  const [modeFilter, setModeFilter] = useState<'All' | 'Solo' | 'Group'>('All');
  const [search, setSearch] = useState('');
  const [editingEvent, setEditingEvent] = useState<FestivalEvent | null | undefined>(undefined);
  const [editingSettings, setEditingSettings] = useState(false);
  const [togglingSlug, setTogglingSlug] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const { savedSlugs } = useMySchedule();

  const handleToggleEventGate = async (ev: FestivalEvent) => {
    if (!token) return;
    setTogglingSlug(ev.slug);
    try {
      const res = await fetch(`/api/admin/events/${ev.slug}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ registrationOpen: !(ev.registrationOpen !== false) }),
      });
      if (res.status === 401) {
        clearSession();
        return;
      }
      if (res.ok) notifyLiveDataChanged();
    } finally {
      setTogglingSlug(null);
    }
  };

  const handleBulkToggle = async (registrationOpen: boolean) => {
    if (!token) return;
    setBulkBusy(true);
    try {
      const res = await fetch('/api/superadmin/events/bulk-toggle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          registrationOpen,
          category: category === 'All' ? 'all' : category,
        }),
      });
      if (res.status === 401) {
        clearSession();
        return;
      }
      if (res.ok) notifyLiveDataChanged();
    } finally {
      setBulkBusy(false);
    }
  };

  useEffect(() => {
    setCategory(initialCat);
  }, [initialCat]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (category !== 'All' && ev.category !== category) return false;
      if (modeFilter !== 'All' && ev.participationType !== modeFilter) return false;
      if (q) {
        const hay = `${ev.title} ${ev.category} ${ev.shortDescription} ${ev.code} ${ev.venue}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, category, modeFilter, search]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-3 max-w-2xl">
          <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
            AAKANKSHA 2027 · Complete Event Catalog
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white text-balance">
            All {events.length} Solo & Group Event Portals
          </h1>
          <p className="text-sm sm:text-base text-slate-300">
            Select any competition to inspect rules, time limits, venue schedules, and register online.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <Link
            to="/my-schedule"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-amber-200 bg-amber-400/10 border border-amber-400/35 rounded-xl hover:bg-amber-400/20 transition-colors whitespace-nowrap"
          >
            My Schedule ({savedSlugs.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          {settings.brochureUrl && (
            <a
              href={settings.brochureUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-white/10 border border-white/15 rounded-xl hover:bg-white/15 transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-amber-400" />
              Download Official Brochure (PDF)
            </a>
          )}
        </div>
      </div>

      {settings.showRegistrationBanner && settings.registrationBanner && (
        <div className="stage-glass rounded-2xl border border-amber-400/30 bg-amber-400/[0.06] px-5 py-3.5 text-xs sm:text-sm text-amber-100 flex items-center justify-between gap-3">
          <span>{settings.registrationBanner}</span>
          <span className="font-mono text-[11px] font-semibold text-amber-300 shrink-0">
            {settings.datesBadge}
          </span>
        </div>
      )}

      {editMode && (
        <div className="stage-glass rounded-2xl border border-fuchsia-400/35 bg-fuchsia-500/[0.06] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-fuchsia-200">
            Superadmin Events Controls ({category === 'All' ? 'All Wings' : category})
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditingEvent(null)}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300"
            >
              <Plus className="w-3.5 h-3.5" /> Add Event
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkToggle(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-emerald-200 bg-emerald-500/15 border border-emerald-400/35 rounded-lg hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Unlock className="w-3.5 h-3.5" /> Open {category === 'All' ? 'All' : category}
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkToggle(false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-rose-200 bg-rose-500/15 border border-rose-400/35 rounded-lg hover:bg-rose-500/25 disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" /> Close {category === 'All' ? 'All' : category}
            </button>
            <button
              type="button"
              onClick={() => setEditingSettings(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-slate-200 bg-white/5 border border-white/15 rounded-lg hover:bg-white/10"
            >
              <Pencil className="w-3.5 h-3.5" /> Edit Banner
            </button>
          </div>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="stage-glass p-3.5 sm:p-4 border border-white/10 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div className="flex sm:flex-wrap items-center gap-1.5 p-1 bg-black/30 rounded-xl border border-white/10 overflow-x-auto no-scrollbar">
          {['All', ...EVENT_CATEGORIES.map((c) => c.name)].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                category === cat
                  ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-black/30 rounded-xl border border-white/10 self-start sm:self-auto">
            {(['All', 'Solo', 'Group'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  modeFilter === m
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events, codes, venues..."
              aria-label="Search events"
              className="w-full pl-9 pr-3 py-2 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
            />
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 tabular-nums">
        <span>
          Showing {filtered.length} of {events.length} events (35 Solo · 14 Group)
        </span>
        <span>Auditions: New Lecture Theatre Complex, I.Sc., BHU</span>
      </div>

      {/* Brochure General Instructions */}
      <div className="stage-glass rounded-2xl border border-amber-400/20 bg-amber-400/[0.04] p-4 sm:p-5 text-xs text-slate-300 grid grid-cols-1 md:grid-cols-3 gap-3">
        <p>
          <strong className="text-amber-300">Reporting & ID:</strong> Arrive 30 minutes early with a valid BHU Student ID / passbook. In group events, <em>every</em> member must carry their own ID.
        </p>
        <p>
          <strong className="text-amber-300">Team Limits:</strong> Strict adherence to participant & accompanist limits per event; extra inclusions are not permitted.
        </p>
        <p>
          <strong className="text-amber-300">Code of Conduct:</strong> Explosives, fire, harmful substances, vulgarity, or misconduct result in immediate disqualification.
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="stage-glass border border-white/10 rounded-2xl p-12 text-center space-y-3">
          <p className="font-display text-xl font-bold text-white">No matching events found</p>
          <p className="text-sm text-slate-400">
            Try clearing your search keyword or switching category filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('All');
              setModeFilter('All');
              setSearch('');
            }}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((ev) => {
            const isOpen = ev.registrationOpen !== false;
            return (
              <article
                key={ev.slug}
                className="group flex flex-col border border-white/10 rounded-2xl bg-[#0D0E1B] overflow-hidden hover:border-violet-400/50 transition-all"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#131426]">
                  <SafeImage
                    src={ev.image}
                    alt={ev.title}
                    className="w-full h-full object-cover object-[center_20%] group-hover:scale-105 transition-transform duration-300"
                    fallbackLabel={ev.title}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D0E1B] via-transparent to-transparent" />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black/65 backdrop-blur-md text-amber-300 border border-amber-400/30">
                      {ev.category}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black/65 backdrop-blur-md text-slate-200 border border-white/15">
                      {ev.participationType}
                    </span>
                  </div>
                  {!isOpen && (
                    <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/80 text-white">
                      <Lock className="w-3 h-3" /> Closed
                    </span>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-mono text-violet-300">{ev.code}</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-amber-400" />
                        {ev.scheduleDate}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-white leading-snug">
                      {ev.title}
                    </h2>
                    <p className="text-sm text-slate-400 line-clamp-2">{ev.shortDescription}</p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-1">
                      {ev.allottedMinutes && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-fuchsia-400" />
                          {ev.allottedMinutes} mins
                        </span>
                      )}
                      {ev.participationType === 'Group' && (
                        <span>
                          Team: {ev.minTeamSize}–{ev.maxTeamSize}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400 truncate">
                      <MapPin className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      <span className="truncate">{ev.venue}</span>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {editMode && (
                        <>
                          <button
                            type="button"
                            disabled={togglingSlug === ev.slug}
                            onClick={() => handleToggleEventGate(ev)}
                            className={`px-2.5 py-2 text-[11px] font-semibold rounded-lg border ${
                              isOpen
                                ? 'text-rose-200 bg-rose-500/15 border-rose-400/35'
                                : 'text-emerald-200 bg-emerald-500/15 border-emerald-400/35'
                            }`}
                          >
                            {isOpen ? 'Close' : 'Open'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingEvent(ev)}
                            aria-label={`Edit ${ev.title}`}
                            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-fuchsia-200 bg-fuchsia-500/20 border border-fuchsia-400/35 rounded-lg hover:bg-fuchsia-500/30"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <SaveToScheduleButton slug={ev.slug} compact />
                      <Link
                        to={`/register/${ev.slug}`}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          isOpen
                            ? 'text-slate-950 bg-amber-400 hover:bg-amber-300'
                            : 'text-slate-200 bg-white/10 hover:bg-white/15'
                        }`}
                      >
                        {isOpen ? 'Register' : 'Rules & Info'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editingEvent !== undefined && (
        <EventEditModal event={editingEvent} onClose={() => setEditingEvent(undefined)} />
      )}
      {editingSettings && (
        <SiteSettingsEditModal settings={settings} onClose={() => setEditingSettings(false)} />
      )}
    </div>
  );
}
