import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BellRing,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  GripVertical,
  Mail,
  Pin,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import {
  AnnouncementTag,
  FESTIVAL_EVENTS,
  FestivalAnnouncement,
  SponsorRecord,
  TeamMemberRecord,
} from '../../data/events';
import { notifyLiveDataChanged } from '../../lib/supabasePublic';
import {
  reorderIdsByIndex,
  reorderMembersByIds,
  saveTeamGroupOrder,
  TEAM_GROUP_SECTIONS,
  type TeamGroupType,
} from '../../lib/teamReorder';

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
  const [pushStats, setPushStats] = useState<{
    configured: boolean;
    totalSubscribers: number;
    announcementSubscribers: number;
    savedEventSubscribers: number;
  } | null>(null);
  const [pushAudience, setPushAudience] = useState<'all' | 'event'>('all');
  const [pushEventSlug, setPushEventSlug] = useState(FESTIVAL_EVENTS[0]?.slug || '');
  const [pushTitle, setPushTitle] = useState('');
  const [pushBody, setPushBody] = useState('');
  const [pushSending, setPushSending] = useState(false);
  const [pushResultMsg, setPushResultMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/push/stats', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setPushStats(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [token]);

  const handleSendManualPush = async (e: FormEvent) => {
    e.preventDefault();
    setPushSending(true);
    setPushResultMsg(null);
    onError(null);
    try {
      const res = await fetch('/api/admin/push/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          audience: pushAudience,
          eventSlug: pushAudience === 'event' ? pushEventSlug : undefined,
          title: pushTitle,
          body: pushBody,
        }),
      });
      if (res.status === 401) return onAuthExpired();
      const data = (await res.json()) as {
        ok?: boolean;
        sent?: number;
        failed?: number;
        removed?: number;
        error?: string;
      };
      if (!res.ok) {
        onError(data.error || 'Could not send push notification.');
        return;
      }
      setPushTitle('');
      setPushBody('');
      setPushResultMsg(
        `Sent to ${data.sent ?? 0} device(s)${
          data.removed ? ` (${data.removed} expired subscription(s) cleaned)` : ''
        }.`
      );
    } finally {
      setPushSending(false);
    }
  };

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
        <p className="text-[11px] text-slate-400">
          Publishing a notice automatically sends a push notification to all subscribed devices.
        </p>
      </form>

      <form
        onSubmit={handleSendManualPush}
        className="stage-glass rounded-2xl border border-violet-400/25 bg-violet-500/[0.04] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-violet-300 text-xs font-semibold uppercase tracking-wider">
            <BellRing className="w-4 h-4" /> Direct Push Notification Broadcast
          </div>
          {pushStats && (
            <span className="text-[11px] font-mono text-slate-300">
              {pushStats.configured
                ? `${pushStats.totalSubscribers} active device(s) · ${pushStats.announcementSubscribers} notice · ${pushStats.savedEventSubscribers} saved-event`
                : 'VAPID keys not configured on server'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={pushAudience}
            onChange={(e) => setPushAudience(e.target.value === 'event' ? 'event' : 'all')}
            className="px-3.5 py-2.5 text-sm bg-[#0D0E1B] border border-white/15 rounded-xl text-white"
          >
            <option value="all">All Notice Subscribers</option>
            <option value="event">Users Who Saved a Specific Event</option>
          </select>
          {pushAudience === 'event' ? (
            <select
              value={pushEventSlug}
              onChange={(e) => setPushEventSlug(e.target.value)}
              className="sm:col-span-2 px-3.5 py-2.5 text-sm bg-[#0D0E1B] border border-white/15 rounded-xl text-white"
            >
              {FESTIVAL_EVENTS.map((ev) => (
                <option key={ev.slug} value={ev.slug}>
                  {ev.category} — {ev.title}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              required
              value={pushTitle}
              onChange={(e) => setPushTitle(e.target.value)}
              placeholder="Notification Title *"
              className={`sm:col-span-2 ${inputClass}`}
            />
          )}
        </div>

        {pushAudience === 'event' && (
          <input
            type="text"
            required
            value={pushTitle}
            onChange={(e) => setPushTitle(e.target.value)}
            placeholder="Notification Title (e.g. Solo Dance Reporting in 30 mins) *"
            className={inputClass}
          />
        )}

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <input
            type="text"
            required
            value={pushBody}
            onChange={(e) => setPushBody(e.target.value)}
            placeholder="Alert message (e.g. Report to New Lecture Theatre Complex with Student ID) *"
            className={`flex-1 ${inputClass}`}
          />
          <button
            type="submit"
            disabled={pushSending || (pushStats !== null && !pushStats.configured)}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-violet-600 rounded-xl hover:bg-violet-500 disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            {pushSending ? 'Sending...' : 'Send Push Alert'}
          </button>
        </div>

        {pushResultMsg && (
          <p className="text-xs font-medium text-emerald-300">{pushResultMsg}</p>
        )}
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
  const [mGroup, setMGroup] = useState<TeamGroupType>('students');
  const [mPhone, setMPhone] = useState('');
  const [mShowPhone, setMShowPhone] = useState(false);
  const [mImage, setMImage] = useState('/img/logo.png');

  const [editingMemberId, setEditingMemberId] = useState<number | null>(null);
  const [emName, setEmName] = useState('');
  const [emRole, setEmRole] = useState('');
  const [emDept, setEmDept] = useState('');
  const [emGroup, setEmGroup] = useState<TeamGroupType>('students');
  const [emPhone, setEmPhone] = useState('');
  const [emShowPhone, setEmShowPhone] = useState(false);
  const [emImage, setEmImage] = useState('');

  const [sName, setSName] = useState('');
  const [sTier, setSTier] = useState<'Title' | 'Co-Sponsor' | 'Partner'>('Partner');
  const [sImage, setSImage] = useState('/img/sponsors/1.png');

  const [orderedMembers, setOrderedMembers] = useState<TeamMemberRecord[]>(members);
  const [draggedMember, setDraggedMember] = useState<{
    id: number;
    groupType: TeamGroupType;
  } | null>(null);
  const [dragOverMemberId, setDragOverMemberId] = useState<number | null>(null);
  const [savingOrderGroup, setSavingOrderGroup] = useState<TeamGroupType | null>(null);
  const [orderSavedMessage, setOrderSavedMessage] = useState<string | null>(null);

  useEffect(() => {
    setOrderedMembers(members);
  }, [members]);

  const commitGroupReorder = async (
    groupType: TeamGroupType,
    fromIndex: number,
    toIndex: number
  ) => {
    if (fromIndex === toIndex || savingOrderGroup) return;
    const groupList = orderedMembers.filter((m) => m.groupType === groupType);
    const ids = groupList.map((m) => m.id).filter((id): id is number => typeof id === 'number');
    if (ids.length !== groupList.length) {
      return onError('All members in this section must be saved in Supabase before reordering.');
    }

    const nextIds = reorderIdsByIndex(ids, fromIndex, toIndex);
    const reorderedGroup = reorderMembersByIds(groupList, nextIds);
    const previousMembers = orderedMembers;

    setOrderedMembers((prev) =>
      TEAM_GROUP_SECTIONS.flatMap((sec) =>
        sec.key === groupType ? reorderedGroup : prev.filter((item) => item.groupType === sec.key)
      )
    );
    setOrderSavedMessage(null);
    setSavingOrderGroup(groupType);
    onError(null);

    const result = await saveTeamGroupOrder(token, groupType, nextIds);
    setSavingOrderGroup(null);

    if (!result.ok) {
      setOrderedMembers(previousMembers);
      if (result.status === 401) return onAuthExpired();
      return onError(result.error || 'Could not save team order.');
    }

    if (result.members) {
      setOrderedMembers(result.members);
    }
    setOrderSavedMessage('Order saved & live on website');
    notifyLiveDataChanged();
    onRefresh();
  };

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

  const deleteMember = async (id?: number, name?: string) => {
    if (!id) return;
    if (!window.confirm(`Remove ${name || 'this member'} from the organizing team?`)) return;
    const res = await fetch(`/api/admin/team/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) return onAuthExpired();
    notifyLiveDataChanged();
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
              onChange={(e) => setMGroup(e.target.value as TeamGroupType)}
              className="px-3 py-2 text-xs bg-[#0D0E1B] border border-white/15 rounded-lg text-white"
            >
              <option value="leadership">Institute Leadership</option>
              <option value="advisors">Student Advisor</option>
              <option value="students">Coordinators</option>
              <option value="web">Web Team</option>
              <option value="core">Core Team</option>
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

        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-violet-400/20 bg-violet-500/10 text-[11px] text-slate-300">
          <span>
            Drag &amp; drop members within each section (or use{' '}
            <strong className="text-white">↑ / ↓</strong>) to set their display order on the website.
          </span>
          {savingOrderGroup ? (
            <span className="font-semibold text-amber-300">Saving order...</span>
          ) : orderSavedMessage ? (
            <span className="font-semibold text-emerald-300">{orderSavedMessage}</span>
          ) : null}
        </div>

        <div className="space-y-4">
          {TEAM_GROUP_SECTIONS.map((section) => {
            const groupItems = orderedMembers.filter((m) => m.groupType === section.key);
            if (groupItems.length === 0) return null;
            return (
              <div
                key={section.key}
                className="rounded-2xl border border-white/10 bg-[#0A0B16]/70 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 px-1">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      {section.label} ({groupItems.length})
                    </h3>
                    <p className="text-[11px] text-slate-400">{section.hint}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  {groupItems.map((m, idx) => {
                    const isEditing = editingMemberId === m.id;
                    const memberId = m.id;
                    const canDrag = Boolean(memberId) && !isEditing && !savingOrderGroup;
                    const isDragging = draggedMember?.id === memberId;
                    const isDropTarget =
                      dragOverMemberId === memberId &&
                      draggedMember?.groupType === section.key &&
                      draggedMember?.id !== memberId;

                    return (
                      <div
                        key={memberId || m.name}
                        draggable={canDrag}
                        onDragStart={(e) => {
                          if (!memberId || !canDrag) return;
                          setDraggedMember({ id: memberId, groupType: section.key });
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', String(memberId));
                        }}
                        onDragOver={(e) => {
                          if (
                            !memberId ||
                            !draggedMember ||
                            draggedMember.groupType !== section.key ||
                            draggedMember.id === memberId
                          ) {
                            return;
                          }
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverMemberId !== memberId) {
                            setDragOverMemberId(memberId);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverMemberId === memberId) setDragOverMemberId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverMemberId(null);
                          if (!draggedMember || draggedMember.groupType !== section.key) {
                            setDraggedMember(null);
                            return;
                          }
                          const fromIndex = groupItems.findIndex(
                            (item) => item.id === draggedMember.id
                          );
                          setDraggedMember(null);
                          if (fromIndex >= 0 && fromIndex !== idx) {
                            void commitGroupReorder(section.key, fromIndex, idx);
                          }
                        }}
                        onDragEnd={() => {
                          setDraggedMember(null);
                          setDragOverMemberId(null);
                        }}
                        className={`rounded-xl border px-3.5 py-2.5 space-y-2.5 transition-all ${
                          isDropTarget
                            ? 'border-amber-400 bg-amber-500/10 ring-2 ring-amber-400/50'
                            : 'border-white/10 bg-[#0D0E1B]'
                        } ${isDragging ? 'opacity-50' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`shrink-0 ${
                                canDrag
                                  ? 'text-slate-400 hover:text-amber-300 cursor-grab active:cursor-grabbing'
                                  : 'text-slate-600 cursor-default'
                              }`}
                              title={canDrag ? 'Drag to reorder' : undefined}
                            >
                              <GripVertical className="w-4 h-4" />
                            </span>
                            <span className="text-[11px] font-mono text-slate-500 w-5 shrink-0">
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-white truncate">
                                {m.name}{' '}
                                <span className="text-amber-300 font-normal">· {m.role}</span>
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">{m.dept}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {memberId && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0 || Boolean(savingOrderGroup)}
                                  onClick={() => void commitGroupReorder(section.key, idx, idx - 1)}
                                  className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none"
                                  aria-label={`Move ${m.name} up`}
                                  title="Move up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    idx === groupItems.length - 1 || Boolean(savingOrderGroup)
                                  }
                                  onClick={() => void commitGroupReorder(section.key, idx, idx + 1)}
                                  className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none"
                                  aria-label={`Move ${m.name} down`}
                                  title="Move down"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    isEditing ? setEditingMemberId(null) : startEditMember(m)
                                  }
                                  className="p-1.5 text-slate-400 hover:text-amber-300"
                                  aria-label={`Edit ${m.name}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteMember(m.id, m.name)}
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
                                setEmGroup(e.target.value as TeamGroupType)
                              }
                              className="px-3 py-2 text-xs bg-[#07070D] border border-white/15 rounded-lg text-white"
                            >
                              <option value="leadership">Institute Leadership</option>
                              <option value="advisors">Student Advisor</option>
                              <option value="students">Coordinators</option>
                              <option value="web">Web Team</option>
                              <option value="core">Core Team</option>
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
