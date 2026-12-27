import { useState, type FormEvent } from 'react';
import { Bell, CheckCircle2, Edit3, Eye, EyeOff, Mail, Pin, Plus, Trash2 } from 'lucide-react';
import {
  AnnouncementTag,
  FestivalAnnouncement,
  SponsorRecord,
  TeamMemberRecord,
} from '../../data/events';

export interface ContactMessageRecord {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'Unread' | 'Resolved';
  createdAt: string;
}

interface CmsBaseProps {
  token: string;
  isSuperadmin?: boolean;
  onRefresh: () => void;
  onAuthExpired: () => void;
  onError: (msg: string | null) => void;
}

export function AdminAnnouncementsTab({
  token,
  announcements,
  isSuperadmin = false,
  onRefresh,
  onAuthExpired,
  onError,
}: CmsBaseProps & { announcements: FestivalAnnouncement[] }) {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [tag, setTag] = useState<AnnouncementTag>('General');
  const [link, setLink] = useState('/events');
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError(null);
    try {
      const res = await fetch('/api/admin/announcements', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title, summary, tag, link, pinned, published: true }),
      });
      if (res.status === 401) return onAuthExpired();
      const data = (await res.json()) as { error?: string };
      if (!res.ok) return onError(data.error || 'Could not create announcement.');
      setTitle('');
      setSummary('');
      setPinned(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const toggleField = async (ann: FestivalAnnouncement, patch: Partial<FestivalAnnouncement>) => {
    const res = await fetch(`/api/admin/announcements/${ann.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(patch),
    });
    if (res.status === 401) return onAuthExpired();
    if (!res.ok) return onError('Could not update announcement.');
    onRefresh();
  };

  const remove = async (id: number) => {
    const res = await fetch(`/api/admin/announcements/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) return onAuthExpired();
    onRefresh();
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm bg-black/40 border border-white/15 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400';

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="stage-glass rounded-2xl border border-white/10 p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wider">
          <Bell className="w-4 h-4" /> Post Live Festival Bulletin
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Announcement Headline *"
            className={`sm:col-span-2 ${inputClass}`}
          />
          <select
            value={tag}
            onChange={(e) => setTag(e.target.value as AnnouncementTag)}
            className="px-3.5 py-2.5 text-sm bg-[#0D0E1B] border border-white/15 rounded-xl text-white"
          >
            <option value="General">General</option>
            <option value="Urgent">Urgent</option>
            <option value="Schedule">Schedule</option>
            <option value="Results">Results</option>
          </select>
        </div>
        <textarea
          rows={2}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Details for students (reporting time, rules update, etc.)"
          className={inputClass}
        />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <input
              type="text"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="Action link (e.g. /events or /leaderboard)"
              className="px-3.5 py-2 text-xs bg-black/40 border border-white/15 rounded-lg text-white w-64"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="h-4 w-4 rounded border-white/25 bg-black/40 text-amber-400"
              />
              Pin to top
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Publishing...' : 'Publish Notice'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {announcements.map((ann) => (
          <div
            key={ann.id}
            className="rounded-xl border border-white/10 bg-[#0D0E1B] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11px]">
                <span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-200 border border-violet-400/30 font-semibold">
                  {ann.tag}
                </span>
                {ann.pinned && (
                  <span className="text-amber-300 font-semibold inline-flex items-center gap-1">
                    <Pin className="w-3 h-3" /> Pinned
                  </span>
                )}
                {!ann.published && <span className="text-slate-500">Draft (Hidden)</span>}
              </div>
              <p className="font-display text-base font-bold text-white">{ann.title}</p>
              {ann.summary && <p className="text-xs text-slate-400">{ann.summary}</p>}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => toggleField(ann, { pinned: !ann.pinned })}
                className={`px-2.5 py-1.5 text-xs rounded-lg border ${
                  ann.pinned
                    ? 'bg-amber-400/15 text-amber-300 border-amber-400/30'
                    : 'bg-white/5 text-slate-300 border-white/10'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => toggleField(ann, { published: !ann.published })}
                className="px-2.5 py-1.5 text-xs rounded-lg border bg-white/5 text-slate-200 border-white/10 hover:bg-white/10"
              >
                {ann.published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
              {isSuperadmin && (
                <button
                  type="button"
                  onClick={() => remove(ann.id)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border bg-white/5 text-slate-400 hover:text-rose-400 border-white/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminTeamSponsorsTab({
  token,
  members,
  sponsors,
  onRefresh,
  onAuthExpired,
  onError,
}: CmsBaseProps & { members: TeamMemberRecord[]; sponsors: SponsorRecord[] }) {
  const [mName, setMName] = useState('');
  const [mRole, setMRole] = useState('');
  const [mDept, setMDept] = useState('Institute of Science, BHU');
  const [mGroup, setMGroup] = useState<'leadership' | 'advisors' | 'web' | 'students'>('students');
  const [mPhone, setMPhone] = useState('');
  const [mShowPhone, setMShowPhone] = useState(false);
  const [mImage, setMImage] = useState('/img/logo.png');

  const [editingMemberId, setEditingMemberId] = useState<number | null>(null);
  const [emName, setEmName] = useState('');
  const [emRole, setEmRole] = useState('');
  const [emDept, setEmDept] = useState('');
  const [emGroup, setEmGroup] = useState<'leadership' | 'advisors' | 'web' | 'students'>('students');
  const [emPhone, setEmPhone] = useState('');
  const [emShowPhone, setEmShowPhone] = useState(false);
  const [emImage, setEmImage] = useState('');

  const [sName, setSName] = useState('');
  const [sTier, setSTier] = useState<'Title' | 'Co-Sponsor' | 'Partner'>('Partner');
  const [sImage, setSImage] = useState('/img/sponsors/1.png');

  const addMember = async (e: FormEvent) => {
    e.preventDefault();
    onError(null);
    const res = await fetch('/api/admin/team', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        groupType: mGroup,
        name: mName,
        role: mRole,
        dept: mDept,
        phone: mPhone,
        showPhone: mShowPhone,
        image: mImage,
      }),
    });
    if (res.status === 401) return onAuthExpired();
    if (!res.ok) return onError('Could not add team member.');
    setMName('');
    setMRole('');
    setMPhone('');
    setMShowPhone(false);
    onRefresh();
  };

  const deleteMember = async (id?: number) => {
    if (!id) return;
    const res = await fetch(`/api/admin/team/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) return onAuthExpired();
    onRefresh();
  };

  const startEditMember = (m: TeamMemberRecord) => {
    if (!m.id) return;
    setEditingMemberId(m.id);
    setEmName(m.name);
    setEmRole(m.role);
    setEmDept(m.dept);
    setEmGroup(m.groupType);
    setEmPhone(m.phone || '');
    setEmShowPhone(Boolean(m.showPhone));
    setEmImage(m.image);
  };

  const saveEditMember = async (id: number) => {
    onError(null);
    const res = await fetch(`/api/admin/team/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: emName,
        role: emRole,
        dept: emDept,
        groupType: emGroup,
        phone: emPhone,
        showPhone: emShowPhone,
        image: emImage,
      }),
    });
    if (res.status === 401) return onAuthExpired();
    if (!res.ok) return onError('Could not update team member.');
    setEditingMemberId(null);
    onRefresh();
  };

  const addSponsor = async (e: FormEvent) => {
    e.preventDefault();
    onError(null);
    const res = await fetch('/api/admin/sponsors', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name: sName, tier: sTier, image: sImage, active: true }),
    });
    if (res.status === 401) return onAuthExpired();
    if (!res.ok) return onError('Could not add sponsor.');
    setSName('');
    onRefresh();
  };

  const deleteSponsor = async (id?: number) => {
    if (!id) return;
    const res = await fetch(`/api/admin/sponsors/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) return onAuthExpired();
    onRefresh();
  };

  const inputClass =
    'w-full px-3 py-2 text-xs bg-black/40 border border-white/15 rounded-lg text-white placeholder:text-slate-500';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      {/* Team Management */}
      <div className="space-y-4">
        <h2 className="font-display text-xl font-bold text-white">Organizing Team ({members.length})</h2>
        <form
          onSubmit={addMember}
          className="stage-glass rounded-2xl border border-white/10 p-4 space-y-3"
        >
          <p className="text-xs font-semibold text-amber-300">Add Committee Member</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={mName}
              onChange={(e) => setMName(e.target.value)}
              placeholder="Full Name *"
              className={inputClass}
            />
            <input
              type="text"
              required
              value={mRole}
              onChange={(e) => setMRole(e.target.value)}
              placeholder="Role (e.g. Cultural Lead) *"
              className={inputClass}
            />
            <select
              value={mGroup}
              onChange={(e) => setMGroup(e.target.value as 'leadership' | 'advisors' | 'web' | 'students')}
              className="px-3 py-2 text-xs bg-[#0D0E1B] border border-white/15 rounded-lg text-white"
            >
              <option value="students">Coordinators</option>
              <option value="web">Web Team</option>
              <option value="advisors">Faculty Advisor</option>
              <option value="leadership">Institute Leadership</option>
            </select>
            <input
              type="text"
              value={mPhone}
              onChange={(e) => setMPhone(e.target.value)}
              placeholder="Phone (optional)"
              className={inputClass}
            />
            <input
              type="text"
              required
              value={mDept}
              onChange={(e) => setMDept(e.target.value)}
              placeholder="Department *"
              className={inputClass}
            />
            <input
              type="text"
              value={mImage}
              onChange={(e) => setMImage(e.target.value)}
              placeholder="Image URL (/img/team/...)"
              className={inputClass}
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={mShowPhone}
              onChange={(e) => setMShowPhone(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-white/25 bg-black/40 text-amber-400"
            />
            <span>Show phone number publicly (off by default)</span>
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300"
          >
            <Plus className="w-3.5 h-3.5" /> Add Member
          </button>
        </form>

        <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
          {members.map((m) => {
            const isEditing = editingMemberId === m.id;
            return (
              <div
                key={m.id || m.name}
                className="rounded-xl border border-white/10 bg-[#0D0E1B] px-4 py-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-white">
                      {m.name} <span className="text-amber-300 font-normal">· {m.role}</span>
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {m.groupType} · {m.dept}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {m.id && (
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingMemberId(null) : startEditMember(m))}
                        className="p-1.5 text-slate-400 hover:text-amber-300"
                        aria-label={`Edit ${m.name}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteMember(m.id)}
                      className="p-1.5 text-slate-500 hover:text-rose-400"
                      aria-label={`Remove ${m.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isEditing && m.id && (
                  <div className="pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={emName}
                      onChange={(e) => setEmName(e.target.value)}
                      placeholder="Full Name"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      value={emRole}
                      onChange={(e) => setEmRole(e.target.value)}
                      placeholder="Designation"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      value={emDept}
                      onChange={(e) => setEmDept(e.target.value)}
                      placeholder="Department"
                      className={inputClass}
                    />
                    <select
                      value={emGroup}
                      onChange={(e) =>
                        setEmGroup(e.target.value as 'leadership' | 'advisors' | 'web' | 'students')
                      }
                      className="px-3 py-2 text-xs bg-[#07070D] border border-white/15 rounded-lg text-white"
                    >
                      <option value="students">Coordinators</option>
                      <option value="web">Web Team</option>
                      <option value="advisors">Faculty Advisor</option>
                      <option value="leadership">Institute Leadership</option>
                    </select>
                    <input
                      type="text"
                      value={emImage}
                      onChange={(e) => setEmImage(e.target.value)}
                      placeholder="Photo URL"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      value={emPhone}
                      onChange={(e) => setEmPhone(e.target.value)}
                      placeholder="Phone (optional)"
                      className={inputClass}
                    />
                    <label className="sm:col-span-2 flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={emShowPhone}
                        onChange={(e) => setEmShowPhone(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-white/25 bg-black/40 text-amber-400"
                      />
                      <span>Show phone number publicly</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => saveEditMember(m.id!)}
                      className="px-3 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300"
                    >
                      Save Changes
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Sponsors Management */}
      <div className="space-y-4">
        <h2 className="font-display text-xl font-bold text-white">Sponsors ({sponsors.length})</h2>
        <form
          onSubmit={addSponsor}
          className="stage-glass rounded-2xl border border-white/10 p-4 space-y-3"
        >
          <p className="text-xs font-semibold text-amber-300">Add Festival Sponsor</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              placeholder="Sponsor Name *"
              className={inputClass}
            />
            <select
              value={sTier}
              onChange={(e) => setSTier(e.target.value as 'Title' | 'Co-Sponsor' | 'Partner')}
              className="px-3 py-2 text-xs bg-[#0D0E1B] border border-white/15 rounded-lg text-white"
            >
              <option value="Title">Title</option>
              <option value="Co-Sponsor">Co-Sponsor</option>
              <option value="Partner">Partner</option>
            </select>
            <input
              type="text"
              value={sImage}
              onChange={(e) => setSImage(e.target.value)}
              placeholder="Logo URL (/img/sponsors/...)"
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 rounded-lg hover:bg-amber-300"
          >
            <Plus className="w-3.5 h-3.5" /> Add Sponsor
          </button>
        </form>

        <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
          {sponsors.map((s) => (
            <div
              key={s.id || s.name}
              className="rounded-xl border border-white/10 bg-[#0D0E1B] px-4 py-3 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-semibold text-white">{s.name}</p>
                <p className="text-[11px] text-amber-300">{s.tier}</p>
              </div>
              <button
                type="button"
                onClick={() => deleteSponsor(s.id)}
                className="p-1.5 text-slate-500 hover:text-rose-400"
                aria-label={`Remove ${s.name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminInboxTab({
  token,
  messages,
  isSuperadmin = false,
  onRefresh,
  onAuthExpired,
}: CmsBaseProps & { messages: ContactMessageRecord[] }) {
  const toggleStatus = async (msg: ContactMessageRecord) => {
    const next = msg.status === 'Resolved' ? 'Unread' : 'Resolved';
    const res = await fetch(`/api/admin/contacts/${msg.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: next }),
    });
    if (res.status === 401) return onAuthExpired();
    onRefresh();
  };

  const remove = async (id: number) => {
    const res = await fetch(`/api/admin/contacts/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) return onAuthExpired();
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-white">
        Contact Helpdesk Inbox ({messages.length})
      </h2>
      {messages.length === 0 ? (
        <div className="stage-glass rounded-2xl border border-white/10 p-10 text-center text-sm text-slate-400">
          No messages received yet.
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className="rounded-2xl border border-white/10 bg-[#0D0E1B] p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      m.status === 'Resolved'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                        : 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
                    }`}
                  >
                    {m.status}
                  </span>
                  <span className="font-semibold text-white">{m.name}</span>
                  <span className="text-slate-400 inline-flex items-center gap-1">
                    <Mail className="w-3 h-3" /> {m.email}
                  </span>
                </div>
                <p className="font-display text-base font-bold text-white">{m.subject}</p>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{m.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleStatus(m)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-white/5 border border-white/15 rounded-lg hover:bg-white/10"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  {m.status === 'Resolved' ? 'Reopen' : 'Resolve'}
                </button>
                {isSuperadmin && (
                  <button
                    type="button"
                    onClick={() => remove(m.id)}
                    className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg border border-white/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
