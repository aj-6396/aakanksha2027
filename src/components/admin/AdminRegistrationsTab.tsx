import { useMemo, useState } from 'react';
import {
  Check,
  Columns3,
  Download,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { EVENT_CATEGORIES } from '../../data/events';

export interface RegistrationRecord {
  id: number;
  registrationCode: string;
  eventSlug: string;
  eventTitle: string;
  category: string;
  fullName: string;
  email: string;
  phone: string;
  enrollmentNo: string;
  department: string;
  courseYear: string;
  participationMode: string;
  teamName: string;
  teamMembers: string[];
  entryDetails: string;
  accompaniment: string;
  instagramId?: string;
  hasPhoto?: boolean;
  driveFileUrl?: string;
  attendance: 'Pending' | 'Present' | 'Absent';
  score: string;
  createdAt: string;
}

export interface EventWithUsers {
  slug: string;
  code: string;
  serialNo: number;
  title: string;
  category: string;
  participationType: 'Solo' | 'Group';
  scheduleDate: string;
  venue: string;
  registeredCount: number;
  users: RegistrationRecord[];
}

const EXPORT_COLUMN_OPTIONS = [
  { key: 'registrationCode', label: 'Registration Code' },
  { key: 'eventCode', label: 'Event Code' },
  { key: 'eventTitle', label: 'Event Title' },
  { key: 'category', label: 'Category' },
  { key: 'fullName', label: 'Participant Name' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'enrollmentNo', label: 'BHU Enrollment No' },
  { key: 'department', label: 'Department' },
  { key: 'courseYear', label: 'Course & Year' },
  { key: 'participationMode', label: 'Format' },
  { key: 'teamName', label: 'Team Name' },
  { key: 'teamMembers', label: 'Team Members' },
  { key: 'entryDetails', label: 'Style / Tradition / Track' },
  { key: 'accompaniment', label: 'Accompaniment' },
  { key: 'instagramId', label: 'Instagram ID' },
  { key: 'driveFileUrl', label: 'Google Drive Photo' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'score', label: 'Score' },
  { key: 'createdAt', label: 'Registered At (UTC)' },
] as const;

type ExportColumnKey = (typeof EXPORT_COLUMN_OPTIONS)[number]['key'];
const ALL_COLUMN_KEYS: ExportColumnKey[] = EXPORT_COLUMN_OPTIONS.map((c) => c.key);

interface AdminRegistrationsTabProps {
  token: string;
  eventsData: EventWithUsers[];
  isSuperadmin?: boolean;
  onRefresh: () => void;
  onAuthExpired: () => void;
  onError: (msg: string | null) => void;
}

export function AdminRegistrationsTab({
  token,
  eventsData,
  isSuperadmin = false,
  onRefresh,
  onAuthExpired,
  onError,
}: AdminRegistrationsTabProps) {
  const [selectedEventSlug, setSelectedEventSlug] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [onlyWithEntries, setOnlyWithEntries] = useState(false);
  const [search, setSearch] = useState('');
  const [downloadingCsvFor, setDownloadingCsvFor] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [selectedColumns, setSelectedColumns] = useState<ExportColumnKey[]>(ALL_COLUMN_KEYS);
  const [showColumnPicker, setShowColumnPicker] = useState(false);
  const [scoreDrafts, setScoreDrafts] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [downloadingPhotoId, setDownloadingPhotoId] = useState<number | null>(null);

  const handleDownloadPhoto = async (row: RegistrationRecord) => {
    setDownloadingPhotoId(row.id);
    onError(null);
    const triggerDirectAnchor = (href: string, downloadName: string, external = false) => {
      const anchor = document.createElement('a');
      anchor.href = href;
      if (external) {
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
      } else {
        anchor.download = downloadName;
      }
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    };

    try {
      const modeRes = await fetch(`/api/admin/registrations/${row.id}/photo?mode=url`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (modeRes.status === 401) return onAuthExpired();
      if (!modeRes.ok) {
        const errData = (await modeRes.json().catch(() => ({}))) as { error?: string };
        return onError(errData.error || `Could not download photo for ${row.fullName}.`);
      }

      const meta = (await modeRes.json()) as {
        source?: 'storage' | 'drive';
        url?: string;
        directUrl?: string;
        viewUrl?: string;
        filename?: string;
      };

      // Supabase direct signed URL bypasses Vercel's 4.5 MB limit completely
      if (meta.source === 'storage' && meta.url) {
        triggerDirectAnchor(meta.url, meta.filename || 'photo.jpg', false);
        return;
      }

      // Google Drive item: stream via proxy when <= 4 MB (with participant filename), else fall back to direct Drive download
      const binRes = await fetch(`/api/admin/registrations/${row.id}/photo`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (binRes.status === 401) return onAuthExpired();
      if (binRes.ok) {
        const blob = await binRes.blob();
        const cd = binRes.headers.get('content-disposition') || '';
        const match = cd.match(/filename="([^"]+)"/i);
        const safeFallback =
          meta.filename ||
          `${row.fullName.replace(/[^a-zA-Z0-9]+/g, '_')}_${row.enrollmentNo}_${row.registrationCode}.jpg`;
        const url = URL.createObjectURL(blob);
        triggerDirectAnchor(url, match?.[1] || safeFallback, false);
        URL.revokeObjectURL(url);
        return;
      }

      const fallbackDrive = meta.directUrl || meta.viewUrl || row.driveFileUrl;
      if (fallbackDrive) {
        triggerDirectAnchor(fallbackDrive, meta.filename || 'photo.jpg', true);
        return;
      }

      const errData = (await binRes.json().catch(() => ({}))) as { error?: string };
      onError(errData.error || `Could not download photo for ${row.fullName}.`);
    } catch {
      onError('Network error while downloading photo.');
    } finally {
      setDownloadingPhotoId(null);
    }
  };

  const visibleEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return eventsData
      .filter((ev) => {
        if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
        if (selectedEventSlug !== 'all' && ev.slug !== selectedEventSlug) return false;
        if (onlyWithEntries && ev.users.length === 0) return false;
        return true;
      })
      .map((ev) => {
        if (!q) return ev;
        const filteredUsers = ev.users.filter((u) =>
          `${u.fullName} ${u.email} ${u.enrollmentNo} ${u.registrationCode} ${u.teamName} ${u.department} ${u.instagramId || ''}`
            .toLowerCase()
            .includes(q)
        );
        return { ...ev, users: filteredUsers };
      })
      .filter((ev) => {
        if (!q) return true;
        return ev.users.length > 0 || ev.title.toLowerCase().includes(q) || ev.code.toLowerCase().includes(q);
      });
  }, [eventsData, categoryFilter, selectedEventSlug, onlyWithEntries, search]);

  const toggleColumn = (key: ExportColumnKey) => {
    setSelectedColumns((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) return prev;
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  };

  const handleDownloadCsv = async (scopeSlug: string) => {
    setDownloadingCsvFor(scopeSlug);
    onError(null);
    try {
      const params = new URLSearchParams();
      if (scopeSlug !== 'all') {
        params.set('eventSlug', scopeSlug);
      } else {
        if (selectedEventSlug !== 'all') params.set('eventSlug', selectedEventSlug);
        if (categoryFilter !== 'all') params.set('category', categoryFilter);
        if (search.trim()) params.set('search', search.trim());
      }
      if (selectedColumns.length > 0 && selectedColumns.length < ALL_COLUMN_KEYS.length) {
        params.set('columns', selectedColumns.join(','));
      }

      const res = await fetch(`/api/admin/registrations.csv?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        onError(errData.error || 'Could not export CSV.');
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      a.download = `aakanksha-2027-${scopeSlug === 'all' ? 'filtered' : scopeSlug}-${dateStr}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      onError('Network error while generating CSV export.');
    } finally {
      setDownloadingCsvFor(null);
    }
  };

  const handleUpdateRecord = async (
    id: number,
    payload: { attendance?: 'Pending' | 'Present' | 'Absent'; score?: string }
  ) => {
    setSavingId(id);
    onError(null);
    try {
      const res = await fetch(`/api/admin/registrations/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await res.json()) as { registration?: RegistrationRecord; error?: string };
      if (!res.ok || !data.registration) {
        onError(data.error || 'Could not save attendance/score update.');
        return;
      }
      setSavedId(id);
      window.setTimeout(() => setSavedId((curr) => (curr === id ? null : curr)), 1800);
      onRefresh();
    } catch {
      onError('Network error while saving attendance or score.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await fetch(`/api/admin/registrations/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      if (!res.ok) {
        onError('Could not remove registration.');
        return;
      }
      setConfirmDeleteId(null);
      onRefresh();
    } catch {
      onError('Network error while deleting record.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter & Export Controls */}
      <div className="stage-glass rounded-2xl border border-white/10 p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setSelectedEventSlug('all');
            }}
            aria-label="Filter by category"
            className="px-3 py-2.5 text-sm bg-[#0D0E1B] border border-white/15 rounded-xl text-white focus:outline-none focus:border-amber-400"
          >
            <option value="all">All Categories</option>
            {EVENT_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={selectedEventSlug}
            onChange={(e) => setSelectedEventSlug(e.target.value)}
            aria-label="Select event"
            className="px-3 py-2.5 text-sm bg-[#0D0E1B] border border-white/15 rounded-xl text-white focus:outline-none focus:border-amber-400"
          >
            <option value="all">All Events ({eventsData.length})</option>
            {eventsData
              .filter((ev) => categoryFilter === 'all' || ev.category === categoryFilter)
              .map((ev) => (
                <option key={ev.slug} value={ev.slug}>
                  {ev.title} ({ev.registeredCount})
                </option>
              ))}
          </select>

          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Quick check-in: search code (AAK27-...), name, email, enrollment..."
              className="w-full pl-9 pr-3 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <button
            type="button"
            onClick={() => handleDownloadCsv('all')}
            disabled={downloadingCsvFor !== null}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            {downloadingCsvFor === 'all' ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyWithEntries}
              onChange={(e) => setOnlyWithEntries(e.target.checked)}
              className="h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400"
            />
            Show only events with registered participants
          </label>

          <button
            type="button"
            onClick={() => setShowColumnPicker((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200"
          >
            <Columns3 className="w-3.5 h-3.5" />
            CSV Columns ({selectedColumns.length}/{ALL_COLUMN_KEYS.length})
          </button>
        </div>

        {showColumnPicker && (
          <div className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-200">Select columns for CSV export</p>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedColumns(ALL_COLUMN_KEYS)}
                  className="text-amber-300 hover:underline font-medium"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedColumns([
                      'registrationCode',
                      'eventTitle',
                      'fullName',
                      'email',
                      'phone',
                      'enrollmentNo',
                      'attendance',
                      'score',
                    ])
                  }
                  className="text-slate-400 hover:text-white hover:underline"
                >
                  Roster Essentials
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              {EXPORT_COLUMN_OPTIONS.map((col) => (
                <label
                  key={col.key}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedColumns.includes(col.key)}
                    onChange={() => toggleColumn(col.key)}
                    className="h-3.5 w-3.5 rounded border-white/25 bg-black/40 text-amber-400"
                  />
                  <span className="truncate">{col.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Per-Event Registration Cards */}
      <div className="space-y-6">
        {visibleEvents.map((ev) => (
          <section
            key={ev.slug}
            className="rounded-2xl border border-white/10 bg-[#0D0E1B] overflow-hidden"
          >
            <div className="px-5 py-4 bg-white/[0.03] border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="font-mono text-violet-300">{ev.code}</span>
                  <span>·</span>
                  <span className="font-semibold text-amber-300">{ev.category}</span>
                  <span>·</span>
                  <span>{ev.participationType}</span>
                  <span>·</span>
                  <span>{ev.scheduleDate}</span>
                </div>
                <h2 className="font-display text-lg font-bold text-white">{ev.title}</h2>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-slate-200 tabular-nums">
                  <Users className="w-3.5 h-3.5 text-violet-400" />
                  {ev.users.length} {ev.users.length === 1 ? 'entry' : 'entries'}
                </span>
                <button
                  type="button"
                  disabled={ev.users.length === 0 || downloadingCsvFor !== null}
                  onClick={() => handleDownloadCsv(ev.slug)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg hover:bg-amber-400/20 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  {downloadingCsvFor === ev.slug ? 'Exporting...' : 'Event CSV'}
                </button>
              </div>
            </div>

            {ev.users.length === 0 ? (
              <div className="px-5 py-6 text-xs text-slate-500">
                No participants registered for this event yet.
              </div>
            ) : (
              <>
                {/* Mobile Card Layout for Venue Check-In */}
                <div className="md:hidden divide-y divide-white/10">
                  {ev.users.map((row) => {
                    const draftScore = scoreDrafts[row.id] ?? row.score ?? '';
                    const isSaving = savingId === row.id;
                    const isSaved = savedId === row.id;
                    const scoreChanged = draftScore !== (row.score ?? '');

                    return (
                      <div key={row.id} className="p-4 space-y-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono font-semibold text-amber-300">
                              {row.registrationCode}
                            </p>
                            <p className="font-semibold text-sm text-white truncate">
                              {row.fullName}
                            </p>
                            <p className="text-slate-400 truncate">{row.email}</p>
                            <p className="text-slate-400 tabular-nums">
                              {row.phone} · {row.enrollmentNo}
                            </p>
                          </div>
                          {isSuperadmin && (
                            <div className="shrink-0">
                              {confirmDeleteId === row.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(row.id)}
                                    className="px-2 py-1 text-[11px] font-semibold text-white bg-rose-600 rounded-md"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 text-[11px] text-slate-300"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(row.id)}
                                  aria-label={`Delete registration ${row.registrationCode}`}
                                  className="p-1.5 text-slate-400 hover:text-rose-400 rounded-md"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="text-slate-400 space-y-0.5">
                          <p>
                            {row.department} · {row.courseYear}
                          </p>
                          {row.participationMode === 'Group' && (
                            <p className="text-violet-300">
                              Team {row.teamName}: {[row.fullName, ...row.teamMembers].join(', ')}
                            </p>
                          )}
                          {row.accompaniment && (
                            <p className="text-slate-300">Accomp: {row.accompaniment}</p>
                          )}
                          {row.instagramId && (
                            <p className="text-fuchsia-300">IG: {row.instagramId}</p>
                          )}
                          {(row.hasPhoto || row.driveFileUrl) && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {row.hasPhoto && (
                                <button
                                  type="button"
                                  disabled={downloadingPhotoId === row.id}
                                  onClick={() => void handleDownloadPhoto(row)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-amber-400/15 text-amber-300 border border-amber-400/35 hover:bg-amber-400/25 disabled:opacity-60"
                                >
                                  <Download className="w-3 h-3" />
                                  {downloadingPhotoId === row.id ? 'Downloading...' : 'Download Photo'}
                                </button>
                              )}
                              {row.driveFileUrl && (
                                <a
                                  href={row.driveFileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] text-sky-300 underline"
                                >
                                  Drive Copy
                                </a>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <select
                            aria-label={`Mobile attendance for ${row.fullName}`}
                            value={row.attendance || 'Pending'}
                            disabled={isSaving}
                            onChange={(e) =>
                              handleUpdateRecord(row.id, {
                                attendance: e.target.value as 'Pending' | 'Present' | 'Absent',
                              })
                            }
                            className={`px-2.5 py-2 text-xs font-semibold rounded-lg border bg-[#07070D] ${
                              row.attendance === 'Present'
                                ? 'border-emerald-400/40 text-emerald-300'
                                : row.attendance === 'Absent'
                                ? 'border-rose-400/40 text-rose-300'
                                : 'border-white/15 text-slate-300'
                            }`}
                          >
                            <option value="Pending">Pending</option>
                            <option value="Present">Present</option>
                            <option value="Absent">Absent</option>
                          </select>

                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={draftScore}
                              onChange={(e) =>
                                setScoreDrafts((prev) => ({
                                  ...prev,
                                  [row.id]: e.target.value,
                                }))
                              }
                              placeholder="Score"
                              aria-label={`Mobile score for ${row.fullName}`}
                              className="w-full px-2.5 py-2 text-xs font-mono text-center bg-black/40 border border-white/15 rounded-lg text-white tabular-nums"
                            />
                            {scoreChanged && (
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => handleUpdateRecord(row.id, { score: draftScore })}
                                className="px-2.5 py-2 text-[11px] font-semibold text-slate-950 bg-amber-400 rounded-lg shrink-0"
                              >
                                Save
                              </button>
                            )}
                            {isSaved && !scoreChanged && (
                              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table Layout */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        <th className="py-3 px-4">Code</th>
                        <th className="py-3 px-4">Participant</th>
                        <th className="py-3 px-4">BHU Details</th>
                        <th className="py-3 px-4">Track / Team</th>
                        <th className="py-3 px-4">Attendance</th>
                        <th className="py-3 px-4">Score (0–100)</th>
                        {isSuperadmin && <th className="py-3 px-4 text-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10 text-xs">
                      {ev.users.map((row) => {
                        const draftScore = scoreDrafts[row.id] ?? row.score ?? '';
                        const isSaving = savingId === row.id;
                        const isSaved = savedId === row.id;
                        const scoreChanged = draftScore !== (row.score ?? '');

                        return (
                          <tr key={row.id} className="hover:bg-white/[0.02]">
                            <td className="py-3 px-4 font-mono font-semibold text-amber-300 whitespace-nowrap">
                              {row.registrationCode}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-white">{row.fullName}</p>
                              <p className="text-slate-400">{row.email}</p>
                              <p className="text-slate-400 tabular-nums">{row.phone}</p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-mono text-slate-200">{row.enrollmentNo}</p>
                              <p className="text-slate-400">{row.department}</p>
                              <p className="text-slate-500">{row.courseYear}</p>
                            </td>
                            <td className="py-3 px-4 max-w-[240px]">
                              {row.participationMode === 'Group' ? (
                                <p className="text-violet-300">
                                  Team {row.teamName}: {[row.fullName, ...row.teamMembers].join(', ')}
                                </p>
                              ) : (
                                <p className="text-slate-400">Solo Entry</p>
                              )}
                              {row.entryDetails && (
                                <p className="text-slate-300 mt-0.5">{row.entryDetails}</p>
                              )}
                              {row.accompaniment && (
                                <p className="text-slate-400 mt-0.5">Accomp: {row.accompaniment}</p>
                              )}
                              {row.instagramId && (
                                <p className="text-fuchsia-300 mt-0.5">IG: {row.instagramId}</p>
                              )}
                              {(row.hasPhoto || row.driveFileUrl) && (
                                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                                  {row.hasPhoto && (
                                    <button
                                      type="button"
                                      disabled={downloadingPhotoId === row.id}
                                      onClick={() => void handleDownloadPhoto(row)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-amber-400/15 text-amber-300 border border-amber-400/35 hover:bg-amber-400/25 disabled:opacity-60"
                                    >
                                      <Download className="w-3 h-3" />
                                      {downloadingPhotoId === row.id
                                        ? 'Downloading...'
                                        : 'Download Photo'}
                                    </button>
                                  )}
                                  {row.driveFileUrl && (
                                    <a
                                      href={row.driveFileUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[11px] text-sky-300 underline"
                                    >
                                      Drive
                                    </a>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <select
                                aria-label={`Attendance for ${row.fullName}`}
                                value={row.attendance || 'Pending'}
                                disabled={isSaving}
                                onChange={(e) =>
                                  handleUpdateRecord(row.id, {
                                    attendance: e.target.value as 'Pending' | 'Present' | 'Absent',
                                  })
                                }
                                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border bg-[#07070D] focus:outline-none ${
                                  row.attendance === 'Present'
                                    ? 'border-emerald-400/40 text-emerald-300'
                                    : row.attendance === 'Absent'
                                    ? 'border-rose-400/40 text-rose-300'
                                    : 'border-white/15 text-slate-300'
                                }`}
                              >
                                <option value="Pending">Pending</option>
                                <option value="Present">Present</option>
                                <option value="Absent">Absent</option>
                              </select>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={draftScore}
                                  onChange={(e) =>
                                    setScoreDrafts((prev) => ({
                                      ...prev,
                                      [row.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="—"
                                  aria-label={`Score for ${row.fullName}`}
                                  className="w-16 px-2 py-1 text-xs font-mono text-center bg-black/40 border border-white/15 rounded-lg text-white tabular-nums focus:outline-none focus:border-amber-400"
                                />
                                {scoreChanged && (
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleUpdateRecord(row.id, { score: draftScore })}
                                    className="px-2 py-1 text-[11px] font-semibold text-slate-950 bg-amber-400 rounded-md hover:bg-amber-300"
                                  >
                                    Save
                                  </button>
                                )}
                                {isSaved && !scoreChanged && (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                )}
                              </div>
                            </td>
                            {isSuperadmin && (
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {confirmDeleteId === row.id ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(row.id)}
                                      className="px-2 py-1 text-xs font-semibold text-white bg-rose-600 rounded-md hover:bg-rose-500"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-2 py-1 text-xs text-slate-300 hover:text-white"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(row.id)}
                                    aria-label={`Delete registration ${row.registrationCode}`}
                                    className="p-1.5 text-slate-500 hover:text-rose-400 rounded-md"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
