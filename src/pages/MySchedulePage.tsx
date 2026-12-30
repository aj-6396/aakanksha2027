import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BookmarkCheck,
  Calendar,
  Clock,
  Lock,
  MapPin,
  Pin,
  Trash2,
} from 'lucide-react';
import { useEvents } from '../hooks/useEvents';
import { FestivalAnnouncement, sortEventsByDate } from '../data/events';
import { fetchLiveAnnouncements, subscribeLiveTables } from '../lib/supabasePublic';
import { useMySchedule } from '../lib/mySchedule';
import { PushNotificationButton } from '../components/PushNotificationButton';
import { SafeImage } from '../components/SafeImage';

export function MySchedulePage() {
  const { events } = useEvents();
  const { savedSlugs, prefs, toggleEvent, clearAll, updatePrefs } = useMySchedule();
  const [announcements, setAnnouncements] = useState<FestivalAnnouncement[]>([]);

  const loadAnnouncements = useCallback(async () => {
    const data = await fetchLiveAnnouncements();
    if (data) setAnnouncements(data);
  }, []);

  useEffect(() => {
    void loadAnnouncements();
    return subscribeLiveTables(['announcements'], loadAnnouncements);
  }, [loadAnnouncements]);

  const savedEvents = useMemo(() => {
    const map = new Map(events.map((ev) => [ev.slug.toLowerCase(), ev]));
    return sortEventsByDate(
      savedSlugs
        .map((slug) => map.get(slug))
        .filter((ev): ev is NonNullable<typeof ev> => Boolean(ev))
    );
  }, [events, savedSlugs]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2.5 max-w-2xl">
          <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider inline-flex items-center gap-1.5">
            <BookmarkCheck className="w-3.5 h-3.5" /> Personal Planner & Alerts
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
            My Schedule &amp; Notifications
          </h1>
          <p className="text-sm sm:text-base text-slate-300">
            Track your saved competitions and get instant notifications when event timings change, registrations open, or a new Notice is posted.
          </p>
        </div>

        <Link
          to="/events"
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 whitespace-nowrap self-start md:self-auto"
        >
          Browse All {events.length} Events
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Push Notifications & Preferences Card */}
      <section className="stage-glass rounded-2xl border border-violet-400/30 bg-violet-500/[0.06] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <Bell className="w-5 h-5 text-amber-300" />
              Festival Push Notifications
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              Receive push alerts directly on your phone or desktop even when the site is closed.
            </p>
          </div>
          <PushNotificationButton
            idleLabel="Enable Push Alerts"
            activeLabel="Notifications Enabled"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-black/30 border border-white/10 cursor-pointer hover:border-amber-400/35 transition-colors">
            <input
              type="checkbox"
              checked={prefs.notifySavedEvents}
              onChange={(e) => void updatePrefs({ notifySavedEvents: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400"
            />
            <div>
              <p className="text-xs sm:text-sm font-semibold text-white">Saved Event Alerts</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Notify when registrations open or date, time, or venue updates on events you saved.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-black/30 border border-white/10 cursor-pointer hover:border-amber-400/35 transition-colors">
            <input
              type="checkbox"
              checked={prefs.notifyAnnouncements}
              onChange={(e) => void updatePrefs({ notifyAnnouncements: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400"
            />
            <div>
              <p className="text-xs sm:text-sm font-semibold text-white">Notices &amp; Announcements</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Notify whenever coordinators publish a festival bulletin or urgent announcement.
              </p>
            </div>
          </label>
        </div>
      </section>

      {/* Saved Events Section */}
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
            Saved Events ({savedEvents.length})
          </h2>
          {savedEvents.length > 0 && (
            <button
              type="button"
              onClick={() => clearAll()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-300 hover:text-rose-200"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear Schedule
            </button>
          )}
        </div>

        {savedEvents.length === 0 ? (
          <div className="stage-glass rounded-2xl border border-white/10 p-10 text-center space-y-3">
            <BookmarkCheck className="w-10 h-10 text-amber-300 mx-auto opacity-80" />
            <h3 className="font-display text-xl font-bold text-white">No events saved yet</h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
              Tap <strong>Save to My Schedule</strong> on any competition card to build your personal schedule and receive instant updates when it opens or changes.
            </p>
            <Link
              to="/events"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300"
            >
              Explore Events
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {savedEvents.map((ev) => {
              const isOpen = ev.registrationOpen !== false;
              return (
                <article
                  key={ev.slug}
                  className="flex flex-col rounded-2xl border border-white/10 bg-[#0D0E1B] overflow-hidden"
                >
                  <div className="relative aspect-[16/9] bg-[#131426] overflow-hidden">
                    <SafeImage
                      src={ev.image}
                      alt={ev.title}
                      className="w-full h-full object-cover object-[center_20%]"
                      fallbackLabel={ev.title}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0D0E1B] via-transparent to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black/65 text-amber-300 border border-amber-400/30">
                        {ev.category}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-black/65 text-slate-200 border border-white/15">
                        {ev.participationType}
                      </span>
                    </div>
                    {!isOpen && (
                      <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/85 text-white">
                        <Lock className="w-3 h-3" /> Closed
                      </span>
                    )}
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="font-mono text-violet-300">{ev.code}</span>
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <Calendar className="w-3 h-3" /> {ev.scheduleDate}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-white">{ev.title}</h3>
                      <p className="text-xs text-slate-400 inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                        <span>{ev.venue}</span>
                      </p>
                      {ev.allottedMinutes && (
                        <p className="text-[11px] text-slate-400 inline-flex items-center gap-1.5 ml-3">
                          <Clock className="w-3 h-3 text-violet-400" />
                          {ev.allottedMinutes} mins
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleEvent(ev.slug)}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-rose-200 bg-rose-500/15 border border-rose-400/30 rounded-lg hover:bg-rose-500/25"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                      <Link
                        to={`/register/${ev.slug}`}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
                          isOpen
                            ? 'text-slate-950 bg-amber-400 hover:bg-amber-300'
                            : 'text-white bg-white/10 hover:bg-white/15'
                        }`}
                      >
                        {isOpen ? 'Register' : 'Rules & Info'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Notice & Announcements Archive */}
      {announcements.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-white border-b border-white/10 pb-3">
            Latest Notices &amp; Announcements
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className="stage-glass rounded-2xl border border-white/10 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="px-2.5 py-0.5 rounded-full bg-violet-500/20 text-violet-200 border border-violet-400/30 font-semibold">
                    {ann.tag}
                  </span>
                  {ann.pinned && (
                    <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                      <Pin className="w-3 h-3" /> Pinned
                    </span>
                  )}
                </div>
                <h3 className="font-display text-base font-bold text-white">{ann.title}</h3>
                {ann.summary && <p className="text-xs text-slate-400">{ann.summary}</p>}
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
        </section>
      )}
    </div>
  );
}
