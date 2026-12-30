import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  Calendar,
  Camera,
  Download,
  FileText,
  Flame,
  MapPin,
  Pencil,
  Pin,
  Plus,
  Share,
  Sparkles,
  X,
} from 'lucide-react';
import {
  EVENT_CATEGORIES,
  FestivalAnnouncement,
  SPONSORS,
  SponsorRecord,
  TENTATIVE_SCHEDULE_TIMELINE,
} from '../data/events';
import { useEvents } from '../hooks/useEvents';
import { useSiteSettings } from '../hooks/useSiteSettings';
import {
  fetchLiveAnnouncements,
  fetchLiveSponsors,
  subscribeLiveTables,
} from '../lib/supabasePublic';
import { SafeImage } from '../components/SafeImage';
import { getStoredConsent } from '../lib/consent';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useOrganizerAuth } from '../context/OrganizerAuthContext';
import {
  AnnouncementEditModal,
  EventEditModal,
  SiteSettingsEditModal,
  SponsorEditModal,
} from '../components/InlineEditModals';
import type { FestivalEvent } from '../data/events';
import { GalleryUploadModal } from '../components/GalleryUploadModal';
import { HeroAutoGallery } from '../components/HeroAutoGallery';
import { PushNotificationButton } from '../components/PushNotificationButton';
import { SaveToScheduleButton } from '../components/SaveToScheduleButton';

function readUiPrefs(): { category?: string } {
  try {
    if (!getStoredConsent()?.cachingAndPreferences) return {};
    const raw = window.localStorage.getItem('aakanksha_ui_prefs');
    return raw ? (JSON.parse(raw) as { category?: string }) : {};
  } catch {
    return {};
  }
}

export function HomePage() {
  const { events } = useEvents();
  const { settings } = useSiteSettings();
  const { editMode } = useOrganizerAuth();
  const { isInstalled, isIos, promptInstall } = usePwaInstall();
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [editingSettings, setEditingSettings] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<
    FestivalAnnouncement | null | undefined
  >(undefined);
  const [editingEvent, setEditingEvent] = useState<FestivalEvent | null>(null);
  const [editingSponsor, setEditingSponsor] = useState<SponsorRecord | null | undefined>(undefined);
  const [showGalleryUpload, setShowGalleryUpload] = useState(false);

  const handleAddToHome = async () => {
    const outcome = await promptInstall();
    if (outcome === 'unavailable') {
      setShowInstallHelp((prev) => !prev);
    } else {
      setShowInstallHelp(false);
    }
  };
  const [selectedCategory, setSelectedCategory] = useState<string>(
    () => readUiPrefs().category || 'Music'
  );
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (getStoredConsent()?.cachingAndPreferences) {
        window.localStorage.setItem(
          'aakanksha_ui_prefs',
          JSON.stringify({ category: selectedCategory })
        );
      }
    } catch {
      // Ignore storage error
    }
  }, [selectedCategory]);
  const [announcements, setAnnouncements] = useState<FestivalAnnouncement[]>([]);
  const [sponsors, setSponsors] = useState<SponsorRecord[]>(SPONSORS);

  const loadLiveCms = useCallback(async () => {
    const [anns, sp] = await Promise.all([fetchLiveAnnouncements(), fetchLiveSponsors()]);
    if (anns) setAnnouncements(anns);
    if (sp) setSponsors(sp);
  }, []);

  useEffect(() => {
    loadLiveCms();
    return subscribeLiveTables(['announcements', 'sponsors'], loadLiveCms);
  }, [loadLiveCms]);

  const filteredEvents = useMemo(() => {
    if (selectedCategory === 'All') return events.slice(0, 12);
    return events.filter((e) => e.category === selectedCategory);
  }, [events, selectedCategory]);

  const selectedDateEvents = useMemo(() => {
    if (!selectedDateKey) return [];
    const needle = selectedDateKey.toLowerCase();
    return events.filter((ev) => ev.scheduleDate.toLowerCase().includes(needle));
  }, [events, selectedDateKey]);

  const tagStyle = (tag: string) => {
    if (tag === 'Urgent') return 'bg-rose-500/20 text-rose-300 border-rose-400/30';
    if (tag === 'Results') return 'bg-amber-400/20 text-amber-200 border-amber-400/30';
    if (tag === 'Schedule') return 'bg-violet-500/20 text-violet-200 border-violet-400/30';
    return 'bg-slate-500/20 text-slate-200 border-slate-400/30';
  };

  return (
    <div className="overflow-x-hidden">
      {/* Hero Stage Section */}
      <section className="relative stage-grid-pattern">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 sm:pt-12 sm:pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-6 space-y-6"
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 text-amber-200 text-xs font-medium">
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  Institute of Science · BHU · {settings.datesBadge}
                </div>
                {editMode && (
                  <button
                    type="button"
                    onClick={() => setEditingSettings(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 hover:bg-fuchsia-500/30"
                  >
                    <Pencil className="w-3 h-3" /> Edit Hero & Settings
                  </button>
                )}
              </div>

              <div className="space-y-3">
                <h1 className="font-display text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white leading-[1.04]">
                  AAKANKSHA{' '}
                  <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-amber-300 bg-clip-text text-transparent">
                    2027
                  </span>
                </h1>
                <p className="text-sm sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                  {settings.heroTagline} Explore{' '}
                  <span className="text-white font-semibold">
                    {events.length} solo & group competitions
                  </span>{' '}
                  across music, dance, literature, theatre, fine arts, and campus adventures.
                </p>
              </div>

              {/* Primary CTAs */}
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                <Link
                  to="/events"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 sm:py-3.5 text-sm font-semibold text-slate-950 bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-300 rounded-xl hover:brightness-105 transition-all shadow-lg shadow-amber-500/20 whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  Explore {events.length} Events
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {settings.brochureUrl && (
                  <a
                    href={settings.brochureUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-3.5 text-sm font-semibold text-white bg-white/10 border border-white/15 rounded-xl hover:bg-white/15 transition-colors whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4 text-amber-300" />
                    Official Brochure (PDF)
                  </a>
                )}
                {!isInstalled && (
                  <button
                    type="button"
                    onClick={handleAddToHome}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-3.5 text-sm font-semibold text-white bg-violet-500/20 border border-violet-400/40 rounded-xl hover:bg-violet-500/30 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 text-amber-300" />
                    Add to Home Screen
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowGalleryUpload(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-3.5 text-sm font-semibold text-white bg-fuchsia-500/15 border border-fuchsia-400/35 rounded-xl hover:bg-fuchsia-500/25 transition-colors whitespace-nowrap"
                >
                  <Camera className="w-4 h-4 text-amber-300" />
                  Upload Photo to Gallery
                </button>
              </div>

              {showInstallHelp && !isInstalled && (
                <div className="stage-glass rounded-xl border border-violet-400/30 p-3.5 text-xs text-slate-200 flex items-start justify-between gap-3">
                  <div className="space-y-1 leading-relaxed">
                    <p className="font-semibold text-amber-300">Install AAKANKSHA 2027 on Your Home Screen</p>
                    {isIos ? (
                      <p>
                        Tap the <Share className="w-3.5 h-3.5 inline mx-0.5 text-amber-300" />{' '}
                        <strong>Share</strong> button in Safari, then choose{' '}
                        <strong>Add to Home Screen</strong>.
                      </p>
                    ) : (
                      <p>
                        Open your browser menu (<strong>⋮</strong> or install icon in the address bar) and select{' '}
                        <strong>Install app</strong> / <strong>Add to Home screen</strong>.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowInstallHelp(false)}
                    aria-label="Close install instructions"
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
                <span>Auditions: New Lecture Theatre Complex, I.Sc., BHU</span>
                <span aria-hidden="true">·</span>
                <span>Official @bhu.ac.in Email Required</span>
                <span aria-hidden="true">·</span>
                <a
                  href="#schedule"
                  className="text-amber-300 hover:text-amber-200 font-medium underline underline-offset-4"
                >
                  Schedule
                </a>
              </div>
            </motion.div>

            {/* Hero Stage Visual */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.08 }}
              className="lg:col-span-6"
            >
              <div className="relative rounded-2xl p-[1px] bg-gradient-to-br from-violet-500/50 via-fuchsia-500/30 to-amber-400/50 shadow-2xl shadow-violet-950/40">
                <HeroAutoGallery eventCount={events.length} />
              </div>
            </motion.div>
          </div>

          {/* 3-Column Stage KPI Strip */}
          <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { value: String(events.length), label: 'Competitions (35 Solo · 14 Group)', accent: 'text-violet-300' },
              { value: '06', label: 'Cultural & Literary Wings', accent: 'text-fuchsia-300' },
              { value: '13+', label: 'ISC BHU Departments', accent: 'text-amber-300' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="stage-glass rounded-2xl border border-white/10 p-5 sm:p-6"
              >
                <p className={`font-display text-3xl sm:text-4xl font-extrabold tabular-nums ${kpi.accent}`}>
                  {kpi.value}
                </p>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">{kpi.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Notice Board */}
      {(announcements.length > 0 || editMode) && (
        <section className="py-14 border-t border-white/10 bg-[#0A0B14]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider inline-flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5" /> Notice Board
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                  Festival Bulletins & Updates
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <PushNotificationButton
                  compact
                  idleLabel="Get Notice Alerts"
                  activeLabel="Alerts Enabled"
                />
                <Link
                  to="/my-schedule"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-white/5 border border-white/15 rounded-xl hover:bg-white/10"
                >
                  My Schedule <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                {editMode && (
                  <button
                    type="button"
                    onClick={() => setEditingAnnouncement(null)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300"
                  >
                    <Plus className="w-3.5 h-3.5" /> Post Notice
                  </button>
                )}
              </div>
            </div>

            {announcements.length === 0 ? (
              <p className="text-xs text-slate-400">
                No notices published yet. Click "Post Notice" to add one live.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {announcements.slice(0, 6).map((ann) => (
                  <div
                    key={ann.id}
                    className="stage-glass rounded-2xl border border-white/10 p-5 flex flex-col justify-between gap-4 hover:border-violet-400/40 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${tagStyle(
                            ann.tag
                          )}`}
                        >
                          {ann.tag}
                        </span>
                        <div className="flex items-center gap-2">
                          {ann.pinned && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-amber-300 font-medium">
                              <Pin className="w-3 h-3" /> Pinned
                            </span>
                          )}
                          {editMode && (
                            <button
                              type="button"
                              onClick={() => setEditingAnnouncement(ann)}
                              aria-label={`Edit notice ${ann.title}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/35 hover:bg-fuchsia-500/30"
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </button>
                          )}
                        </div>
                      </div>
                      <h3 className="font-display text-base font-bold text-white leading-snug">
                        {ann.title}
                      </h3>
                      {ann.summary && (
                        <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                          {ann.summary}
                        </p>
                      )}
                    </div>
                    {ann.link && (
                      <Link
                        to={ann.link}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200"
                      >
                        Open Details <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Section 01: Cultural Wings & Event Directory */}
      <section className="py-16 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-violet-400 uppercase tracking-wider">
                  01. Six Cultural Wings
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1">
                  Pick Your Stage
                </h2>
              </div>
              <Link
                to="/events"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-300 hover:text-amber-200"
              >
                Browse Complete Catalog <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {EVENT_CATEGORIES.map((cat) => (
                <Link
                  key={cat.slug}
                  to={`/events/${cat.slug}`}
                  className="group relative rounded-2xl overflow-hidden border border-white/10 bg-[#0D0E1B] hover:border-amber-400/50 transition-all"
                >
                  <div className="aspect-[4/3] overflow-hidden">
                    <SafeImage
                      src={cat.image}
                      alt={cat.name}
                      className="w-full h-full object-cover object-[center_20%] group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-3.5">
                    <h3 className="font-display text-sm font-bold text-white group-hover:text-amber-300 transition-colors">
                      {cat.name}
                    </h3>
                    <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">{cat.tagline}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="space-y-8 pt-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Featured Competitions
                </h3>
                <p className="text-sm text-slate-400 mt-1">
                  Select a wing to preview rules, venues, schedules, and register online.
                </p>
              </div>

              <div className="flex sm:flex-wrap items-center gap-1.5 p-1.5 bg-white/5 border border-white/10 rounded-xl max-w-full overflow-x-auto no-scrollbar self-start">
                {[...EVENT_CATEGORIES.map((c) => c.name), 'All'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                      selectedCategory === cat
                        ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredEvents.map((ev) => (
                <article
                  key={ev.slug}
                  className="group flex flex-col rounded-2xl border border-white/10 bg-[#0D0E1B] overflow-hidden hover:border-violet-400/50 transition-all"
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
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="font-mono text-violet-300">{ev.code}</span>
                        <span>{ev.scheduleDate}</span>
                      </div>
                      <h4 className="font-display text-lg font-bold text-white leading-snug">
                        {ev.title}
                      </h4>
                      <p className="text-sm text-slate-400 line-clamp-2">{ev.shortDescription}</p>
                    </div>

                    <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-400 truncate">{ev.venue}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        {editMode && (
                          <button
                            type="button"
                            onClick={() => setEditingEvent(ev)}
                            aria-label={`Edit ${ev.title}`}
                            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-fuchsia-200 bg-fuchsia-500/20 border border-fuchsia-400/35 rounded-lg hover:bg-fuchsia-500/30"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                        )}
                        <SaveToScheduleButton slug={ev.slug} compact />
                        <Link
                          to={`/register/${ev.slug}`}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
                        >
                          {ev.registrationOpen === false ? 'View Details' : 'Register'}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 02: Date-Wise Festival Schedule */}
      <section id="schedule" className="py-16 border-t border-white/10 bg-[#0A0B14]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
                02. Tentative Schedule · 28 Jan – 21 Feb 2027
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
                AAKANKSHA 2027 Festival Calendar
              </h2>
              <p className="text-sm sm:text-base text-slate-400">
                {settings.scheduleSubtitle} Tap any date below to view competitions &amp; save to your schedule.
              </p>
            </div>

            <Link
              to="/events"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-300 hover:text-amber-200 whitespace-nowrap self-start md:self-auto"
            >
              Browse All {events.length} Events <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {TENTATIVE_SCHEDULE_TIMELINE.map((slot) => {
              const dateKey = `${slot.day} ${slot.month}`;
              const isSelected = selectedDateKey === dateKey;
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(isSelected ? null : dateKey)}
                  aria-expanded={isSelected}
                  className={`flex items-stretch rounded-2xl overflow-hidden border transition-all text-left group ${
                    slot.isFinale
                      ? `sm:col-span-2 lg:col-span-3 bg-gradient-to-r from-violet-900/50 via-[#141229] to-amber-500/20 ${
                          isSelected
                            ? 'border-amber-300 ring-2 ring-amber-400/40'
                            : 'border-amber-400/50 hover:border-amber-300'
                        }`
                      : `bg-[#0D0E1B] ${
                          isSelected
                            ? 'border-amber-400 ring-2 ring-amber-400/35'
                            : 'border-white/10 hover:border-violet-400/45'
                        }`
                  }`}
                >
                  <div
                    className={`w-20 shrink-0 flex flex-col items-center justify-center py-3 px-2 ${
                      slot.isFinale
                        ? 'bg-gradient-to-b from-amber-400 to-yellow-300 text-slate-950'
                        : 'bg-gradient-to-b from-violet-700/80 to-fuchsia-800/70 text-white'
                    }`}
                  >
                    <span className="font-display text-2xl font-extrabold leading-none">
                      {slot.day}
                    </span>
                    <span className="text-[11px] font-bold tracking-widest mt-0.5">{slot.month}</span>
                  </div>
                  <div className="p-3.5 flex-1 flex items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      {slot.isFinale ? (
                        <p className="font-display text-lg font-extrabold tracking-wide text-amber-300">
                          GRAND FINALE — {slot.dateLabel} (Tentative)
                        </p>
                      ) : (
                        <ul className="space-y-0.5 text-xs sm:text-sm font-semibold text-white">
                          {slot.events.map((evName) => (
                            <li key={evName}>{evName}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 transition-transform ${
                        isSelected
                          ? 'text-amber-300 rotate-90'
                          : 'text-slate-400 group-hover:text-amber-300'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {selectedDateKey && (
            <div className="mt-6 rounded-2xl border border-amber-400/35 bg-[#0D0E1B]/95 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-amber-300" />
                  <h3 className="font-display text-lg font-bold text-white">
                    Competitions on {selectedDateKey} 2027 (Tentative)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:text-white bg-white/5 border border-white/10 rounded-lg"
                >
                  <X className="w-3.5 h-3.5" /> Close
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {selectedDateEvents.map((ev) => (
                  <div
                    key={ev.slug}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-white/10 bg-black/35 hover:border-amber-400/40 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span className="font-mono text-violet-300">{ev.code}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-300 font-semibold">{ev.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ev.participationType}</span>
                      </div>
                      <h4 className="font-display text-base font-bold text-white">{ev.title}</h4>
                      <p className="text-xs text-slate-400 inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-fuchsia-400 shrink-0" />
                        <span className="truncate">{ev.venue}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <SaveToScheduleButton slug={ev.slug} compact />
                      <Link
                        to={`/register/${ev.slug}`}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-violet-600/80 hover:bg-violet-500 border border-violet-400/30 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {ev.registrationOpen !== false ? 'Register' : 'Rules & Info'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 03: Heritage, Venue Map & Sponsors */}
      <section className="py-16 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-semibold text-violet-400 uppercase tracking-wider">
                03. About Institute of Science
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-white text-balance">
                Of the Students, By the Students, For the Students
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Comprising thirteen departments across physical, chemical, mathematical, earth, and life sciences, the Institute of Science hosts AAKANKSHA as Banaras Hindu University’s flagship annual youth festival. From classical ragas to street plays and campus treasure hunts, it unites thousands of students every winter.
              </p>
              <div className="flex flex-wrap gap-5 text-sm">
                <Link
                  to="/team"
                  className="font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-4"
                >
                  Meet Organizing Committee →
                </Link>
                <Link
                  to="/gallery"
                  className="font-semibold text-violet-300 hover:text-violet-200 underline underline-offset-4"
                >
                  Explore Photo Archive →
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-white/10 bg-[#0D0E1B]">
                <SafeImage
                  src="/img/about/image.png"
                  alt="Institute of Science, Banaras Hindu University Campus"
                  className="w-full h-full object-cover"
                  fallbackLabel="Institute of Science, BHU"
                />
              </div>
              <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-white/10 bg-[#0D0E1B]">
                <iframe
                  title="Institute of Science BHU Map"
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d14432.421333080558!2d82.98433759526696!3d25.267041847567732!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x398e31877e2add23%3A0x7ddc4f7fcb9a1055!2sFACULTY%20OF%20SCIENCE%20Banaras%20Hindu%20University!5e0!3m2!1sen!2sin!4v1735031656075!5m2!1sen!2sin"
                  className="w-full h-full border-0 grayscale contrast-125 opacity-90"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            </div>
          </div>

          <div className="pt-12 border-t border-white/10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
              <div className="flex items-center gap-3">
                <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
                  Valued Partners & Sponsors
                </p>
                {editMode && (
                  <button
                    type="button"
                    onClick={() => setEditingSponsor(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300"
                  >
                    <Plus className="w-3 h-3" /> Add Sponsor
                  </button>
                )}
              </div>
              <Link to="/contact" className="text-xs text-slate-400 hover:text-white">
                Partner with AAKANKSHA 2027 →
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              {sponsors.map((sponsor) => (
                <div
                  key={sponsor.id ?? sponsor.name}
                  className="relative group rounded-2xl border border-white/10 bg-white/[0.94] p-4 flex flex-col items-center justify-center gap-2 h-28 hover:border-amber-400 transition-colors"
                >
                  {editMode && sponsor.id && (
                    <button
                      type="button"
                      onClick={() => setEditingSponsor(sponsor)}
                      aria-label={`Edit sponsor ${sponsor.name}`}
                      className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-slate-900/90 text-amber-300 border border-white/20 hover:bg-slate-800"
                    >
                      <Pencil className="w-2.5 h-2.5" /> Edit
                    </button>
                  )}
                  <SafeImage
                    src={sponsor.image}
                    alt={sponsor.name}
                    className="max-h-14 w-auto object-contain"
                    fallbackLabel={sponsor.name}
                  />
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                    {sponsor.tier}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {editingSettings && (
        <SiteSettingsEditModal settings={settings} onClose={() => setEditingSettings(false)} />
      )}
      {editingAnnouncement !== undefined && (
        <AnnouncementEditModal
          announcement={editingAnnouncement}
          onClose={() => setEditingAnnouncement(undefined)}
        />
      )}
      {editingEvent && (
        <EventEditModal event={editingEvent} onClose={() => setEditingEvent(null)} />
      )}
      {editingSponsor !== undefined && (
        <SponsorEditModal sponsor={editingSponsor} onClose={() => setEditingSponsor(undefined)} />
      )}
      {showGalleryUpload && (
        <GalleryUploadModal onClose={() => setShowGalleryUpload(false)} />
      )}
    </div>
  );
}
