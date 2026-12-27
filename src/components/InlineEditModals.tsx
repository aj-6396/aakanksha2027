import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  EVENT_CATEGORIES,
  type AnnouncementTag,
  type FestivalAnnouncement,
  type FestivalEvent,
  type SponsorRecord,
  type TeamMemberRecord,
} from '../data/events';
import type { SiteSettings } from '../hooks/useSiteSettings';
import { useOrganizerAuth } from '../context/OrganizerAuthContext';
import { notifyLiveDataChanged } from '../lib/supabasePublic';

function EditorModalFrame({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto stage-glass bg-[#0D0E1B] border border-white/15 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">{title}</h2>
            {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

export function SiteSettingsEditModal({
  settings,
  onClose,
}: {
  settings: SiteSettings;
  onClose: () => void;
}) {
  const { token, clearSession } = useOrganizerAuth();
  const [datesBadge, setDatesBadge] = useState(settings.datesBadge);
  const [heroTagline, setHeroTagline] = useState(settings.heroTagline);
  const [scheduleSubtitle, setScheduleSubtitle] = useState(settings.scheduleSubtitle);
  const [registrationBanner, setRegistrationBanner] = useState(settings.registrationBanner);
  const [showRegistrationBanner, setShowRegistrationBanner] = useState(settings.showRegistrationBanner);
  const [brochureUrl, setBrochureUrl] = useState(settings.brochureUrl);
  const [contactEmail, setContactEmail] = useState(settings.contactEmail);
  const [contactPhones, setContactPhones] = useState(settings.contactPhones);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setSaving(true);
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
      if (res.status === 401) {
        clearSession();
        onClose();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not save site settings.');
        return;
      }
      notifyLiveDataChanged();
      onClose();
    } catch {
      setError('Network error while saving site settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <EditorModalFrame
      title="Edit Live Website Settings"
      subtitle="Changes publish immediately to Home, Events, Contact, and Footer."
      onClose={onClose}
    >
      <form onSubmit={handleSave} className="space-y-3.5 text-xs">
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Festival Dates Badge *</label>
            <input
              type="text"
              required
              value={datesBadge}
              onChange={(e) => setDatesBadge(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Contact Email *</label>
            <input
              type="email"
              required
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="font-semibold text-slate-300">Hero Tagline *</label>
          <input
            type="text"
            required
            value={heroTagline}
            onChange={(e) => setHeroTagline(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="space-y-1">
          <label className="font-semibold text-slate-300">Schedule Section Subtitle</label>
          <input
            type="text"
            value={scheduleSubtitle}
            onChange={(e) => setScheduleSubtitle(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="space-y-1">
          <label className="font-semibold text-slate-300">Events Banner Notice</label>
          <input
            type="text"
            value={registrationBanner}
            onChange={(e) => setRegistrationBanner(e.target.value)}
            className={INPUT_CLASS}
          />
          <label className="flex items-center gap-2 pt-1 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showRegistrationBanner}
              onChange={(e) => setShowRegistrationBanner(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-white/25 bg-black/40 text-amber-400"
            />
            <span>Display notice banner on /events page</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Brochure PDF URL (empty hides button)</label>
            <input
              type="text"
              value={brochureUrl}
              onChange={(e) => setBrochureUrl(e.target.value)}
              placeholder="Leave blank until 2027 PDF is ready"
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Helpline Numbers (empty hides line)</label>
            <input
              type="text"
              value={contactPhones}
              onChange={(e) => setContactPhones(e.target.value)}
              placeholder="Leave blank if hidden"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-white/15 bg-white/5 text-slate-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 disabled:opacity-60"
          >
            {saving ? 'Publishing...' : 'Save & Publish'}
          </button>
        </div>
      </form>
    </EditorModalFrame>
  );
}

export function EventEditModal({
  event,
  onClose,
}: {
  event: FestivalEvent | null;
  onClose: () => void;
}) {
  const { token, clearSession } = useOrganizerAuth();
  const isNew = !event;
  const [title, setTitle] = useState(event?.title || '');
  const [category, setCategory] = useState<string>(event?.category || EVENT_CATEGORIES[0].name);
  const [participationType, setParticipationType] = useState<'Solo' | 'Group'>(
    event?.participationType || 'Solo'
  );
  const [minTeamSize, setMinTeamSize] = useState(
    String(event?.minTeamSize || (event?.participationType === 'Group' ? 2 : 1))
  );
  const [maxTeamSize, setMaxTeamSize] = useState(
    String(event?.maxTeamSize || event?.minTeamSize || 1)
  );
  const [maxAccompanists, setMaxAccompanists] = useState(String(event?.maxAccompanists ?? 0));
  const [image, setImage] = useState(event?.image || '/img/events/miscallenous.jpeg');
  const [scheduleDate, setScheduleDate] = useState(event?.scheduleDate || 'To Be Announced');
  const [scheduleTime, setScheduleTime] = useState(event?.scheduleTime || 'New Lecture Theatre Complex, I.Sc., BHU');
  const [phase, setPhase] = useState(event?.phase || 'Phase 2 (Stage & Auditions)');
  const [venue, setVenue] = useState(event?.venue || 'Swatantrata Bhawan');
  const [shortDescription, setShortDescription] = useState(event?.shortDescription || '');
  const [allottedMinutes, setAllottedMinutes] = useState(
    event?.allottedMinutes ? String(event.allottedMinutes) : ''
  );
  const [rulesText, setRulesText] = useState((event?.rules || []).join('\n'));
  const [registrationOpen, setRegistrationOpen] = useState(Boolean(event?.registrationOpen));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setSaving(true);

    const rules = rulesText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    try {
      const endpoint = isNew ? '/api/admin/events' : `/api/admin/events/${event.slug}`;
      const res = await fetch(endpoint, {
        method: isNew ? 'POST' : 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          category,
          participationType,
          minTeamSize: participationType === 'Group' ? Number(minTeamSize) : 1,
          maxTeamSize: participationType === 'Group' ? Number(maxTeamSize) : 1,
          maxAccompanists: Number(maxAccompanists || 0),
          image,
          scheduleDate,
          scheduleTime,
          phase,
          venue,
          shortDescription,
          allottedMinutes: allottedMinutes.trim() ? Number(allottedMinutes) : null,
          rules,
          registrationOpen,
        }),
      });
      if (res.status === 401) {
        clearSession();
        onClose();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not save event.');
        return;
      }
      notifyLiveDataChanged();
      onClose();
    } catch {
      setError('Network error while saving event.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!token || !event) return;
    if (!window.confirm(`Delete "${event.title}"? This is blocked if registrations exist.`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/events/${event.slug}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        clearSession();
        onClose();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Unable to delete event.');
        return;
      }
      notifyLiveDataChanged();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <EditorModalFrame
      title={isNew ? 'Add New Event' : `Edit Event · ${event.title}`}
      subtitle={isNew ? 'Creates a new competition card live.' : `Event code: ${event.code}`}
      onClose={onClose}
    >
      <form onSubmit={handleSave} className="space-y-3 text-xs">
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200">
            {error}
          </div>
        )}
        <div className="space-y-1">
          <label className="font-semibold text-slate-300">Event Title *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {isNew && (
            <div className="space-y-1">
              <label className="font-semibold text-slate-300">Cultural Wing *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#07070D] border border-white/15 rounded-xl text-white"
              >
                {EVENT_CATEGORIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Registration Format</label>
            <select
              value={participationType}
              onChange={(e) => {
                const next = e.target.value as 'Solo' | 'Group';
                setParticipationType(next);
                if (next === 'Solo') {
                  setMinTeamSize('1');
                  setMaxTeamSize('1');
                } else {
                  setMinTeamSize((prev) => (Number(prev) >= 2 ? prev : '2'));
                  setMaxTeamSize((prev) => (Number(prev) >= 2 ? prev : '6'));
                }
              }}
              className="w-full px-3.5 py-2.5 text-sm bg-[#07070D] border border-white/15 rounded-xl text-white"
            >
              <option value="Solo">Solo</option>
              <option value="Group">Group</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Max Accompanists (0–15)</label>
            <input
              type="number"
              min={0}
              max={15}
              value={maxAccompanists}
              onChange={(e) => setMaxAccompanists(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          {participationType === 'Group' && (
            <>
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Min Participants (2–30)</label>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={minTeamSize}
                  onChange={(e) => setMinTeamSize(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Max Participants (2–30)</label>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={maxTeamSize}
                  onChange={(e) => setMaxTeamSize(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </>
          )}
          <div className="space-y-1 sm:col-span-2">
            <label className="font-semibold text-slate-300">Cover Image URL</label>
            <input
              type="text"
              value={image}
              onChange={(e) => setImage(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Schedule Date *</label>
            <input
              type="text"
              required
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Venue *</label>
            <input
              type="text"
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Schedule Time / Reporting</label>
            <input
              type="text"
              value={scheduleTime}
              onChange={(e) => setScheduleTime(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Time Limit (mins, optional)</label>
            <input
              type="number"
              min={1}
              value={allottedMinutes}
              onChange={(e) => setAllottedMinutes(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="font-semibold text-slate-300">Festival Phase</label>
          <select
            value={phase}
            onChange={(e) => setPhase(e.target.value as FestivalEvent['phase'])}
            className="w-full px-3.5 py-2.5 text-sm bg-[#07070D] border border-white/15 rounded-xl text-white"
          >
            <option value="Phase 1 (Prelims & Written)">Phase 1 (Prelims & Written)</option>
            <option value="Phase 2 (Stage & Auditions)">Phase 2 (Stage & Auditions)</option>
            <option value="Finale Week (Grand Finals)">Finale Week (Grand Finals)</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="font-semibold text-slate-300">Short Description *</label>
          <textarea
            rows={2}
            required
            minLength={10}
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="space-y-1">
          <label className="font-semibold text-slate-300">Rules (one per line)</label>
          <textarea
            rows={4}
            value={rulesText}
            onChange={(e) => setRulesText(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <label className="flex items-center gap-2 text-slate-200 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={registrationOpen}
            onChange={(e) => setRegistrationOpen(e.target.checked)}
            className="h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400"
          />
          <span>Registration Open (students can submit entries)</span>
        </label>

        <div className="flex items-center justify-between gap-2 pt-2">
          {!isNew ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Event
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-white/15 bg-white/5 text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Event'}
            </button>
          </div>
        </div>
      </form>
    </EditorModalFrame>
  );
}

export function AnnouncementEditModal({
  announcement,
  onClose,
}: {
  announcement: FestivalAnnouncement | null;
  onClose: () => void;
}) {
  const { token, clearSession } = useOrganizerAuth();
  const isNew = !announcement;
  const [title, setTitle] = useState(announcement?.title || '');
  const [summary, setSummary] = useState(announcement?.summary || '');
  const [tag, setTag] = useState<AnnouncementTag>(announcement?.tag || 'General');
  const [link, setLink] = useState(announcement?.link || '');
  const [pinned, setPinned] = useState(Boolean(announcement?.pinned));
  const [published, setPublished] = useState(announcement ? announcement.published : true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setSaving(true);
    try {
      const endpoint = isNew
        ? '/api/admin/announcements'
        : `/api/admin/announcements/${announcement.id}`;
      const res = await fetch(endpoint, {
        method: isNew ? 'POST' : 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title, summary, tag, link, pinned, published }),
      });
      if (res.status === 401) {
        clearSession();
        onClose();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not save notice.');
        return;
      }
      notifyLiveDataChanged();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!token || !announcement) return;
    if (!window.confirm(`Delete notice "${announcement.title}"?`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/announcements/${announcement.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        clearSession();
        onClose();
        return;
      }
      if (res.ok) {
        notifyLiveDataChanged();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <EditorModalFrame
      title={isNew ? 'Post Notice Bulletin' : 'Edit Notice Bulletin'}
      onClose={onClose}
    >
      <form onSubmit={handleSave} className="space-y-3 text-xs">
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 space-y-1">
            <label className="font-semibold text-slate-300">Notice Title *</label>
            <input
              type="text"
              required
              minLength={4}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Tag</label>
            <select
              value={tag}
              onChange={(e) => setTag(e.target.value as AnnouncementTag)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#07070D] border border-white/15 rounded-xl text-white"
            >
              <option value="General">General</option>
              <option value="Urgent">Urgent</option>
              <option value="Schedule">Schedule</option>
              <option value="Results">Results</option>
            </select>
          </div>
        </div>
        <div className="space-y-1">
          <label className="font-semibold text-slate-300">Summary</label>
          <textarea
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div className="space-y-1">
          <label className="font-semibold text-slate-300">Optional Internal Link (e.g. /events)</label>
          <input
            type="text"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div className="flex flex-wrap gap-4 pt-1">
          <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400"
            />
            <span>Pin to top</span>
          </label>
          <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              className="h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400"
            />
            <span>Published publicly</span>
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          {!isNew ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-white/15 bg-white/5 text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Notice'}
            </button>
          </div>
        </div>
      </form>
    </EditorModalFrame>
  );
}

export function TeamMemberEditModal({
  member,
  onClose,
}: {
  member: TeamMemberRecord | null;
  onClose: () => void;
}) {
  const { token, clearSession } = useOrganizerAuth();
  const isNew = !member || !member.id;
  const [groupType, setGroupType] = useState<TeamMemberRecord['groupType']>(
    member?.groupType || 'students'
  );
  const [name, setName] = useState(member?.name || '');
  const [role, setRole] = useState(member?.role || '');
  const [dept, setDept] = useState(member?.dept || 'Institute of Science, BHU');
  const [image, setImage] = useState(member?.image || '/img/logo.png');
  const [phone, setPhone] = useState(member?.phone || '');
  const [showPhone, setShowPhone] = useState(Boolean(member?.showPhone));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setSaving(true);
    try {
      const endpoint = isNew ? '/api/admin/team' : `/api/admin/team/${member!.id}`;
      const res = await fetch(endpoint, {
        method: isNew ? 'POST' : 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ groupType, name, role, dept, image, phone, showPhone }),
      });
      if (res.status === 401) {
        clearSession();
        onClose();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not save team member.');
        return;
      }
      notifyLiveDataChanged();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!token || !member?.id) return;
    if (!window.confirm(`Remove ${member.name} from the team?`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/team/${member.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        clearSession();
        onClose();
        return;
      }
      if (res.ok) {
        notifyLiveDataChanged();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <EditorModalFrame
      title={isNew ? 'Add Team Member' : `Edit Team Member · ${member?.name}`}
      onClose={onClose}
    >
      <form onSubmit={handleSave} className="space-y-3 text-xs">
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Full Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Designation / Role *</label>
            <input
              type="text"
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Group *</label>
            <select
              value={groupType}
              onChange={(e) => setGroupType(e.target.value as TeamMemberRecord['groupType'])}
              className="w-full px-3.5 py-2.5 text-sm bg-[#07070D] border border-white/15 rounded-xl text-white"
            >
              <option value="leadership">Institute Leadership</option>
              <option value="advisors">Student Advisor</option>
              <option value="students">Coordinators</option>
              <option value="web">Web Team</option>
              <option value="core">Core Team</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Department / Course *</label>
            <input
              type="text"
              required
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Photo Path / URL</label>
            <input
              type="text"
              value={image}
              onChange={(e) => setImage(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Phone Number (optional)</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-slate-200 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={showPhone}
            onChange={(e) => setShowPhone(e.target.checked)}
            className="h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400"
          />
          <span>Display phone number publicly on Team page</span>
        </label>

        <div className="flex items-center justify-between gap-2 pt-2">
          {!isNew ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-white/15 bg-white/5 text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Member'}
            </button>
          </div>
        </div>
      </form>
    </EditorModalFrame>
  );
}

export function SponsorEditModal({
  sponsor,
  onClose,
}: {
  sponsor: SponsorRecord | null;
  onClose: () => void;
}) {
  const { token, clearSession } = useOrganizerAuth();
  const isNew = !sponsor || !sponsor.id;
  const [name, setName] = useState(sponsor?.name || '');
  const [tier, setTier] = useState<SponsorRecord['tier']>(sponsor?.tier || 'Partner');
  const [image, setImage] = useState(sponsor?.image || '/img/sponsors/1.png');
  const [website, setWebsite] = useState(sponsor?.website || '');
  const [active, setActive] = useState(sponsor ? sponsor.active : true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setSaving(true);
    try {
      const endpoint = isNew ? '/api/admin/sponsors' : `/api/admin/sponsors/${sponsor!.id}`;
      const res = await fetch(endpoint, {
        method: isNew ? 'POST' : 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name, tier, image, website, active }),
      });
      if (res.status === 401) {
        clearSession();
        onClose();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not save sponsor.');
        return;
      }
      notifyLiveDataChanged();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!token || !sponsor?.id) return;
    if (!window.confirm(`Remove sponsor "${sponsor.name}"?`)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/sponsors/${sponsor.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        clearSession();
        onClose();
        return;
      }
      if (res.ok) {
        notifyLiveDataChanged();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <EditorModalFrame
      title={isNew ? 'Add Sponsor / Partner' : `Edit Sponsor · ${sponsor?.name}`}
      onClose={onClose}
    >
      <form onSubmit={handleSave} className="space-y-3 text-xs">
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Sponsor Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Tier</label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as SponsorRecord['tier'])}
              className="w-full px-3.5 py-2.5 text-sm bg-[#07070D] border border-white/15 rounded-xl text-white"
            >
              <option value="Title">Title</option>
              <option value="Co-Sponsor">Co-Sponsor</option>
              <option value="Partner">Partner</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Logo Image URL</label>
            <input
              type="text"
              value={image}
              onChange={(e) => setImage(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-slate-300">Website URL (optional)</label>
            <input
              type="text"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-slate-200 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400"
          />
          <span>Show sponsor on public homepage</span>
        </label>

        <div className="flex items-center justify-between gap-2 pt-2">
          {!isNew ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-white/15 bg-white/5 text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Sponsor'}
            </button>
          </div>
        </div>
      </form>
    </EditorModalFrame>
  );
}
