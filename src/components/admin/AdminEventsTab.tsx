import { useState, type FormEvent } from 'react';
import { Edit3, Lock, Plus, Trash2, Unlock } from 'lucide-react';
import { EVENT_CATEGORIES } from '../../data/events';
import { EventWithCount } from '../../hooks/useEvents';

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
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editPhase, setEditPhase] = useState(PHASES[0]);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [category, setCategory] = useState<string>('Music');
  const [participationType, setParticipationType] = useState<'Solo' | 'Group'>('Solo');
  const [scheduleDate, setScheduleDate] = useState('To Be Announced');
  const [venue, setVenue] = useState('New Lecture Theatre Complex, I.Sc., BHU');
  const [phase, setPhase] = useState(PHASES[1]);
  const [shortDescription, setShortDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const startEdit = (ev: EventWithCount) => {
    setEditingSlug(ev.slug);
    setEditDate(ev.scheduleDate);
    setEditTime(ev.scheduleTime);
    setEditVenue(ev.venue);
    setEditPhase(ev.phase);
  };

  const toggleOpen = async (ev: EventWithCount) => {
    onError(null);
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
    onRefresh();
  };

  const saveEdit = async (slug: string) => {
    setSaving(true);
    onError(null);
    try {
      const res = await fetch(`/api/admin/events/${slug}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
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
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const createEvent = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError(null);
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
          scheduleDate,
          venue,
          phase,
          shortDescription,
        }),
      });
      if (res.status === 401) return onAuthExpired();
      const data = (await res.json()) as { error?: string };
      if (!res.ok) return onError(data.error || 'Could not create event.');
      setTitle('');
      setCode('');
      setShortDescription('');
      setShowCreate(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const deleteEvent = async (slug: string) => {
    onError(null);
    const res = await fetch(`/api/admin/events/${slug}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) return onAuthExpired();
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return onError(data.error || 'Could not delete event.');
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
            Events & Registration Toggle ({events.filter((e) => e.registrationOpen !== false).length}/{events.length} Open)
          </h2>
          <p className="text-xs text-slate-400">
            Turn individual event registration forms ON or OFF anytime, and update schedules & venues.
          </p>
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
              onChange={(e) => setParticipationType(e.target.value as 'Solo' | 'Group')}
              className="px-3 py-2 text-xs bg-[#0D0E1B] border border-white/15 rounded-lg text-white"
            >
              <option value="Solo">Solo</option>
              <option value="Group">Group</option>
            </select>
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
                    <span>{ev.participationType}</span>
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
                    {isEditing ? 'Close' : 'Edit Schedule'}
                  </button>

                  {isSuperadmin && ev.registeredCount === 0 && (
                    <button
                      type="button"
                      onClick={() => deleteEvent(ev.slug)}
                      aria-label={`Delete ${ev.title}`}
                      className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg border border-white/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {isEditing && (
                <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    placeholder="Schedule Date"
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    placeholder="Schedule Time / Info"
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={editVenue}
                    onChange={(e) => setEditVenue(e.target.value)}
                    placeholder="Venue"
                    className={inputClass}
                  />
                  <div className="flex gap-2">
                    <select
                      value={editPhase}
                      onChange={(e) => setEditPhase(e.target.value)}
                      className="flex-1 px-2.5 py-2 text-xs bg-[#07070D] border border-white/15 rounded-lg text-white"
                    >
                      {PHASES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => saveEdit(ev.slug)}
                      className="px-3 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300"
                    >
                      Save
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
