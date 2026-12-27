import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Edit3, ExternalLink, Lock, Plus, Trash2, Unlock } from 'lucide-react';
import { EVENT_CATEGORIES } from '../../data/events';
import { EventWithCount } from '../../hooks/useEvents';
import { notifyLiveDataChanged } from '../../lib/supabasePublic';

interface AdminEventsTabProps {
  token: string;
  events: EventWithCount[];
  isSuperadmin?: boolean;
  onRefresh: () => void;
  onAuthExpired: () => void;
  onError: (msg: string | null) => void;
}

const PHASES = [
  'Phase 1 (Prelims & Written)',
  'Phase 2 (Stage & Auditions)',
  'Finale Week (Grand Finals)',
];

export function AdminEventsTab({
  token,
  events,
  isSuperadmin = false,
  onRefresh,
  onAuthExpired,
  onError,
}: AdminEventsTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [wingFilter, setWingFilter] = useState<string>('all');
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editParticipationType, setEditParticipationType] = useState<'Solo' | 'Group'>('Solo');
  const [editMinTeamSize, setEditMinTeamSize] = useState('1');
  const [editMaxTeamSize, setEditMaxTeamSize] = useState('1');
  const [editMaxAccompanists, setEditMaxAccompanists] = useState('0');
  const [editAllottedMinutes, setEditAllottedMinutes] = useState('');
  const [editImage, setEditImage] = useState('');
  const [editShortDescription, setEditShortDescription] = useState('');
  const [editRulesText, setEditRulesText] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editPhase, setEditPhase] = useState(PHASES[0]);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [category, setCategory] = useState<string>('Music');
  const [participationType, setParticipationType] = useState<'Solo' | 'Group'>('Solo');
  const [minTeamSize, setMinTeamSize] = useState('1');
  const [maxTeamSize, setMaxTeamSize] = useState('1');
  const [maxAccompanists, setMaxAccompanists] = useState('0');
  const [allottedMinutes, setAllottedMinutes] = useState('');
  const [scheduleDate, setScheduleDate] = useState('To Be Announced');
  const [venue, setVenue] = useState('New Lecture Theatre Complex, I.Sc., BHU');
  const [phase, setPhase] = useState(PHASES[1]);
  const [shortDescription, setShortDescription] = useState('');
  const [rulesText, setRulesText] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const startEdit = (ev: EventWithCount) => {
    setSavedNotice(null);
    setEditingSlug(ev.slug);
    setEditTitle(ev.title);
    setEditParticipationType(ev.participationType);
    setEditMinTeamSize(String(ev.minTeamSize || (ev.participationType === 'Group' ? 2 : 1)));
    setEditMaxTeamSize(String(ev.maxTeamSize || ev.minTeamSize || 1));
    setEditMaxAccompanists(String(ev.maxAccompanists ?? 0));
    setEditAllottedMinutes(ev.allottedMinutes ? String(ev.allottedMinutes) : '');
    setEditImage(ev.image || '');
    setEditShortDescription(ev.shortDescription || '');
    setEditRulesText((ev.rules || []).join('\n'));
    setEditDate(ev.scheduleDate);
    setEditTime(ev.scheduleTime);
    setEditVenue(ev.venue);
    setEditPhase(ev.phase);
  };

  const toggleOpen = async (ev: EventWithCount) => {
    onError(null);
    setSavedNotice(null);
    const res = await fetch(`/api/admin/events/${ev.slug}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ registrationOpen: !(ev.registrationOpen !== false) }),
    });
    if (res.status === 401) return onAuthExpired();
    if (!res.ok) return onError('Could not toggle registration status.');
    notifyLiveDataChanged();
    onRefresh();
  };

  const saveEdit = async (slug: string) => {
    setSaving(true);
    onError(null);
    setSavedNotice(null);
    const rules = editRulesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const parsedMin = editParticipationType === 'Group' ? Number(editMinTeamSize) : 1;
    const parsedMax = editParticipationType === 'Group' ? Number(editMaxTeamSize) : 1;
    const parsedAccomp = Number(editMaxAccompanists || 0);
    try {
      const res = await fetch(`/api/admin/events/${slug}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: editTitle,
          participationType: editParticipationType,
          minTeamSize: parsedMin,
          maxTeamSize: parsedMax,
          maxAccompanists: parsedAccomp,
          allottedMinutes: editAllottedMinutes.trim() ? Number(editAllottedMinutes) : null,
          image: editImage,
          shortDescription: editShortDescription,
          rules: rules.length > 0 ? rules : undefined,
          scheduleDate: editDate,
          scheduleTime: editTime,
          venue: editVenue,
          phase: editPhase,
        }),
      });
      if (res.status === 401) return onAuthExpired();
      const data = (await res.json()) as { error?: string };
      if (!res.ok) return onError(data.error || 'Could not update event.');
      setEditingSlug(null);
      setSavedNotice(`Saved form & event settings for "${editTitle}".`);
      notifyLiveDataChanged();
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const createEvent = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError(null);
    setSavedNotice(null);
    const parsedRules = rulesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    try {
      const res = await fetch('/api/admin/events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          code,
          category,
          participationType,
          minTeamSize: participationType === 'Group' ? Number(minTeamSize) : 1,
          maxTeamSize: participationType === 'Group' ? Number(maxTeamSize) : 1,
          maxAccompanists: Number(maxAccompanists || 0),
          allottedMinutes: allottedMinutes.trim() ? Number(allottedMinutes) : null,
          scheduleDate,
          venue,
          phase,
          shortDescription,
          rules: parsedRules.length > 0 ? parsedRules : undefined,
        }),
      });
      if (res.status === 401) return onAuthExpired();
      const data = (await res.json()) as { error?: string };
      if (!res.ok) return onError(data.error || 'Could not create event.');
      setTitle('');
      setCode('');
      setShortDescription('');
      setRulesText('');
      setMinTeamSize('1');
      setMaxTeamSize('1');
      setMaxAccompanists('0');
      setAllottedMinutes('');
      setShowCreate(false);
      notifyLiveDataChanged();
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const deleteEvent = async (slug: string, evTitle: string) => {
    if (!window.confirm(`Delete "${evTitle}"? Events with existing registrations cannot be deleted.`)) {
      return;
    }
    onError(null);
    const res = await fetch(`/api/admin/events/${slug}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) return onAuthExpired();
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return onError(data.error || 'Could not delete event.');
    notifyLiveDataChanged();
    onRefresh();
  };

  const visibleEvents = events.filter((ev) => {
    const isOpen = ev.registrationOpen !== false;
    if (statusFilter === 'open' && !isOpen) return false;
    if (statusFilter === 'closed' && isOpen) return false;
    if (wingFilter !== 'all' && ev.category !== wingFilter) return false;
    return true;
  });

  const inputClass =
    'w-full px-3 py-2 text-xs bg-black/40 border border-white/15 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-white">
            Events &amp; Registration Form Controls ({events.filter((e) => e.registrationOpen !== false).length}/{events.length} Open)
          </h2>
          <p className="text-xs text-slate-400">
            Turn individual event forms ON/OFF and customize team limits, accompanists, rules, time limits, and venues.
          </p>
          {savedNotice && (
            <p className="text-xs font-semibold text-emerald-300 mt-1">{savedNotice}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={wingFilter}
            onChange={(e) => setWingFilter(e.target.value)}
            aria-label="Filter events by cultural wing"
            className="px-3 py-2 text-xs bg-[#0D0E1B] border border-white/15 rounded-xl text-white"
          >
            <option value="all">All Wings</option>
            {EVENT_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'closed')}
            aria-label="Filter events by registration status"
            className="px-3 py-2 text-xs bg-[#0D0E1B] border border-white/15 rounded-xl text-white"
          >
            <option value="all">All Status</option>
            <option value="open">Open Only</option>
            <option value="closed">Closed Only</option>
          </select>

          {isSuperadmin && (
            <button
              type="button"
              onClick={() => setShowCreate((p) => !p)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300"
            >
              <Plus className="w-4 h-4" />
              {showCreate ? 'Cancel New Event' : 'Add New Event'}
            </button>
          )}
        </div>
      </div>

      {isSuperadmin && showCreate && (
        <form
          onSubmit={createEvent}
          className="stage-glass rounded-2xl border border-amber-400/30 p-5 space-y-4"
        >
          <h3 className="font-display text-base font-bold text-white">Create New Competition</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Event Title *"
              className={inputClass}
            />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Event Code (e.g. MUS09)"
              className={`${inputClass} font-mono uppercase`}
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-xs bg-[#0D0E1B] border border-white/15 rounded-lg text-white"
            >
              {EVENT_CATEGORIES.map((c) => (
                <option key={c.slug} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={participationType}
              onChange={(e) => {
                const nextType = e.target.value as 'Solo' | 'Group';
                setParticipationType(nextType);
                if (nextType === 'Solo') {
                  setMinTeamSize('1');
                  setMaxTeamSize('1');
                } else {
                  setMinTeamSize((prev) => (Number(prev) >= 2 ? prev : '2'));
                  setMaxTeamSize((prev) => (Number(prev) >= 2 ? prev : '6'));
                }
              }}
              className="px-3 py-2 text-xs bg-[#0D0E1B] border border-white/15 rounded-lg text-white"
            >
              <option value="Solo">Solo</option>
              <option value="Group">Group</option>
            </select>
            {participationType === 'Group' && (
              <>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={minTeamSize}
                  onChange={(e) => setMinTeamSize(e.target.value)}
                  placeholder="Min Team Size (2–30)"
                  className={inputClass}
                />
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={maxTeamSize}
                  onChange={(e) => setMaxTeamSize(e.target.value)}
                  placeholder="Max Team Size (2–30)"
                  className={inputClass}
                />
              </>
            )}
            <input
              type="number"
              min={0}
              max={15}
              value={maxAccompanists}
              onChange={(e) => setMaxAccompanists(e.target.value)}
              placeholder="Max Accompanists (0–15)"
              className={inputClass}
            />
            <input
              type="number"
              min={1}
              value={allottedMinutes}
              onChange={(e) => setAllottedMinutes(e.target.value)}
              placeholder="Allotted Mins (optional)"
              className={inputClass}
            />
            <input
              type="text"
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
              placeholder="Schedule Date"
              className={inputClass}
            />
            <select
              value={phase}
              onChange={(e) => setPhase(e.target.value)}
              className="px-3 py-2 text-xs bg-[#0D0E1B] border border-white/15 rounded-lg text-white"
            >
              {PHASES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Venue"
              className={`sm:col-span-2 ${inputClass}`}
            />
          </div>
          <textarea
            rows={2}
            required
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
            placeholder="Short description (min 10 characters) *"
            className={inputClass}
          />
          <textarea
            rows={3}
            value={rulesText}
            onChange={(e) => setRulesText(e.target.value)}
            placeholder="Event rules shown on the registration page (one rule per line, optional)"
            className={inputClass}
          />
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300 disabled:opacity-60"
          >
            {saving ? 'Creating...' : 'Publish Event'}
          </button>
        </form>
      )}

      <div className="space-y-3">
        {visibleEvents.map((ev) => {
          const isOpen = ev.registrationOpen !== false;
          const isEditing = editingSlug === ev.slug;
          return (
            <div
              key={ev.slug}
              className="rounded-xl border border-white/10 bg-[#0D0E1B] p-4 space-y-3"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-mono text-violet-300">{ev.code}</span>
                    <span>·</span>
                    <span className="text-amber-300 font-semibold">{ev.category}</span>
                    <span>·</span>
                    <span>
                      {ev.participationType === 'Group'
                        ? `Group (${ev.minTeamSize}–${ev.maxTeamSize})`
                        : 'Solo'}
                      {ev.maxAccompanists > 0 ? ` + up to ${ev.maxAccompanists} accomp.` : ''}
                    </span>
                    {ev.allottedMinutes !== null && (
                      <>
                        <span>·</span>
                        <span>{ev.allottedMinutes}m</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{ev.registeredCount} registered</span>
                  </div>
                  <h3 className="font-display text-base font-bold text-white">{ev.title}</h3>
                  <p className="text-xs text-slate-400">
                    {ev.scheduleDate} · {ev.venue}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleOpen(ev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                      isOpen
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30 hover:bg-emerald-500/25'
                        : 'bg-rose-500/15 text-rose-300 border-rose-400/30 hover:bg-rose-500/25'
                    }`}
                  >
                    {isOpen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {isOpen ? 'Open' : 'Closed'}
                  </button>

                  <button
                    type="button"
                    onClick={() => (isEditing ? setEditingSlug(null) : startEdit(ev))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-white/5 border border-white/15 rounded-lg hover:bg-white/10"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {isEditing ? 'Close' : 'Edit Form & Details'}
                  </button>

                  <Link
                    to={`/register/${ev.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/25 rounded-lg hover:bg-amber-400/20"
                    title="Preview individual registration form"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Form
                  </Link>

                  {isSuperadmin && ev.registeredCount === 0 && (
                    <button
                      type="button"
                      onClick={() => deleteEvent(ev.slug, ev.title)}
                      aria-label={`Delete ${ev.title}`}
                      className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg border border-white/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {isEditing && (
                <div className="pt-4 border-t border-white/10 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Event Title *</label>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Form Format</label>
                      <select
                        value={editParticipationType}
                        onChange={(e) => {
                          const next = e.target.value as 'Solo' | 'Group';
                          setEditParticipationType(next);
                          if (next === 'Solo') {
                            setEditMinTeamSize('1');
                            setEditMaxTeamSize('1');
                          } else {
                            setEditMinTeamSize((prev) => (Number(prev) >= 2 ? prev : '2'));
                            setEditMaxTeamSize((prev) => (Number(prev) >= 2 ? prev : '6'));
                          }
                        }}
                        className="w-full px-3 py-2 text-xs bg-[#07070D] border border-white/15 rounded-lg text-white"
                      >
                        <option value="Solo">Solo</option>
                        <option value="Group">Group</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">
                        Max Accompanists (0–15)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={15}
                        value={editMaxAccompanists}
                        onChange={(e) => setEditMaxAccompanists(e.target.value)}
                        className={inputClass}
                      />
                    </div>

                    {editParticipationType === 'Group' && (
                      <>
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300">
                            Min Participants (2–30)
                          </label>
                          <input
                            type="number"
                            min={2}
                            max={30}
                            value={editMinTeamSize}
                            onChange={(e) => setEditMinTeamSize(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300">
                            Max Participants (2–30)
                          </label>
                          <input
                            type="number"
                            min={2}
                            max={30}
                            value={editMaxTeamSize}
                            onChange={(e) => setEditMaxTeamSize(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                      </>
                    )}

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">
                        Time Limit (mins, optional)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={editAllottedMinutes}
                        onChange={(e) => setEditAllottedMinutes(e.target.value)}
                        placeholder="No time cap"
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Cover Image URL</label>
                      <input
                        type="text"
                        value={editImage}
                        onChange={(e) => setEditImage(e.target.value)}
                        placeholder="/img/events/..."
                        className={inputClass}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Schedule Date *</label>
                      <input
                        type="text"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">
                        Reporting Time / Info
                      </label>
                      <input
                        type="text"
                        value={editTime}
                        onChange={(e) => setEditTime(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Venue *</label>
                      <input
                        type="text"
                        value={editVenue}
                        onChange={(e) => setEditVenue(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300">Festival Phase</label>
                      <select
                        value={editPhase}
                        onChange={(e) => setEditPhase(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs bg-[#07070D] border border-white/15 rounded-lg text-white"
                      >
                        {PHASES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-300">
                      Overview Description (shown beside registration form)
                    </label>
                    <textarea
                      rows={2}
                      value={editShortDescription}
                      onChange={(e) => setEditShortDescription(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-300">
                      Guiding Rules &amp; Evaluation (one rule per line, shown on registration page)
                    </label>
                    <textarea
                      rows={4}
                      value={editRulesText}
                      onChange={(e) => setEditRulesText(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingSlug(null)}
                      className="px-3.5 py-2 text-xs font-medium text-slate-300 bg-white/5 border border-white/15 rounded-lg hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => saveEdit(ev.slug)}
                      className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300 disabled:opacity-60"
                    >
                      {saving ? 'Saving...' : 'Save Form & Event Changes'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
