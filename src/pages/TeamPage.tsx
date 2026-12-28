import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Code2,
  GripVertical,
  Pencil,
  Phone,
  Plus,
} from 'lucide-react';
import { TEAM_MEMBERS, TeamMemberRecord } from '../data/events';
import { SafeImage } from '../components/SafeImage';
import { fetchLiveTeam, notifyLiveDataChanged, subscribeLiveTables } from '../lib/supabasePublic';
import { useOrganizerAuth } from '../context/OrganizerAuthContext';
import { TeamMemberEditModal } from '../components/InlineEditModals';
import {
  reorderIdsByIndex,
  reorderMembersByIds,
  saveTeamGroupOrder,
  type TeamGroupType,
} from '../lib/teamReorder';

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function TeamPage() {
  const [leadership, setLeadership] = useState<TeamMemberRecord[]>(
    TEAM_MEMBERS.leadership.map((m) => ({ ...m, groupType: 'leadership' }))
  );
  const [advisors, setAdvisors] = useState<TeamMemberRecord[]>(
    TEAM_MEMBERS.advisors.map((m) => ({ ...m, groupType: 'advisors' }))
  );
  const [students, setStudents] = useState<TeamMemberRecord[]>(
    TEAM_MEMBERS.students.map((m) => ({ ...m, groupType: 'students' }))
  );
  const [webTeam, setWebTeam] = useState<TeamMemberRecord[]>(
    TEAM_MEMBERS.web.map((m) => ({ ...m, groupType: 'web' }))
  );
  const [coreTeam, setCoreTeam] = useState<TeamMemberRecord[]>(
    TEAM_MEMBERS.core.map((m) => ({ ...m, groupType: 'core' }))
  );
  const { token, isSuperadmin, editMode, clearSession } = useOrganizerAuth();
  const [editingMember, setEditingMember] = useState<TeamMemberRecord | null | undefined>(undefined);
  const [draggedCard, setDraggedCard] = useState<{
    id: number;
    groupType: TeamGroupType;
  } | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<number | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderNotice, setOrderNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadTeam = useCallback(async () => {
    if (isSuperadmin && token) {
      try {
        const res = await fetch('/api/admin/team', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { members?: TeamMemberRecord[] };
          const rows = data.members || [];
          setLeadership(rows.filter((m) => m.groupType === 'leadership'));
          setAdvisors(rows.filter((m) => m.groupType === 'advisors'));
          setStudents(rows.filter((m) => m.groupType === 'students'));
          setWebTeam(rows.filter((m) => m.groupType === 'web'));
          setCoreTeam(rows.filter((m) => m.groupType === 'core'));
          return;
        }
      } catch {
        // fallback to public read
      }
    }
    const data = await fetchLiveTeam();
    if (!data) return;
    setLeadership(data.leadership);
    setAdvisors(data.advisors);
    setStudents(data.students);
    setWebTeam(data.web);
    setCoreTeam(data.core);
  }, [isSuperadmin, token]);

  useEffect(() => {
    loadTeam();
    return subscribeLiveTables(['team_members'], loadTeam);
  }, [loadTeam]);

  const groupStateMap: Record<
    TeamGroupType,
    [TeamMemberRecord[], React.Dispatch<React.SetStateAction<TeamMemberRecord[]>>]
  > = {
    leadership: [leadership, setLeadership],
    advisors: [advisors, setAdvisors],
    students: [students, setStudents],
    web: [webTeam, setWebTeam],
    core: [coreTeam, setCoreTeam],
  };

  const handleReorderGroup = async (
    groupType: TeamGroupType,
    fromIndex: number,
    toIndex: number
  ) => {
    if (!token || !editMode || savingOrder || fromIndex === toIndex) return;
    const [items, setItems] = groupStateMap[groupType];
    const ids = items.map((m) => m.id).filter((id): id is number => typeof id === 'number');
    if (ids.length !== items.length) {
      setOrderNotice({
        type: 'err',
        text: 'All members in this section must exist in Supabase before reordering.',
      });
      return;
    }

    const nextIds = reorderIdsByIndex(ids, fromIndex, toIndex);
    const prevItems = items;
    setItems(reorderMembersByIds(items, nextIds));
    setSavingOrder(true);
    setOrderNotice(null);

    const result = await saveTeamGroupOrder(token, groupType, nextIds);
    setSavingOrder(false);

    if (!result.ok) {
      setItems(prevItems);
      if (result.status === 401) {
        clearSession();
        return;
      }
      setOrderNotice({ type: 'err', text: result.error || 'Could not save new order.' });
      return;
    }

    setOrderNotice({ type: 'ok', text: 'Order saved & published live.' });
    notifyLiveDataChanged();
  };

  const getReorderCardTools = (
    member: TeamMemberRecord,
    groupType: TeamGroupType,
    idx: number,
    groupItems: TeamMemberRecord[],
    compactEdit = false
  ) => {
    const memberId = member.id;
    if (!editMode || !memberId) {
      return { dragProps: {}, overlayControls: null, highlightClass: '' };
    }
    const isDragging = draggedCard?.id === memberId;
    const isDropTarget =
      dragOverCardId === memberId &&
      draggedCard?.groupType === groupType &&
      draggedCard?.id !== memberId;

    return {
      dragProps: {
        draggable: !savingOrder,
        onDragStart: (e: React.DragEvent<HTMLDivElement>) => {
          if (savingOrder) return;
          setDraggedCard({ id: memberId, groupType });
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(memberId));
        },
        onDragOver: (e: React.DragEvent<HTMLDivElement>) => {
          if (!draggedCard || draggedCard.groupType !== groupType || draggedCard.id === memberId) {
            return;
          }
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverCardId !== memberId) setDragOverCardId(memberId);
        },
        onDragLeave: () => {
          if (dragOverCardId === memberId) setDragOverCardId(null);
        },
        onDrop: (e: React.DragEvent<HTMLDivElement>) => {
          e.preventDefault();
          setDragOverCardId(null);
          if (!draggedCard || draggedCard.groupType !== groupType) {
            setDraggedCard(null);
            return;
          }
          const fromIdx = groupItems.findIndex((item) => item.id === draggedCard.id);
          setDraggedCard(null);
          if (fromIdx >= 0 && fromIdx !== idx) {
            void handleReorderGroup(groupType, fromIdx, idx);
          }
        },
        onDragEnd: () => {
          setDraggedCard(null);
          setDragOverCardId(null);
        },
      },
      highlightClass: `${isDropTarget ? 'ring-2 ring-amber-400 border-amber-400' : ''} ${
        isDragging ? 'opacity-50' : ''
      }`,
      overlayControls: (
        <>
          <div className="absolute top-3 left-3 inline-flex items-center gap-0.5 rounded-lg bg-black/55 border border-white/15 px-1 py-0.5 text-slate-300">
            <span
              className="p-0.5 cursor-grab active:cursor-grabbing hover:text-amber-300"
              title="Drag to reorder"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </span>
            <button
              type="button"
              disabled={idx === 0 || savingOrder}
              onClick={() => void handleReorderGroup(groupType, idx, idx - 1)}
              aria-label={`Move ${member.name} earlier`}
              className="p-0.5 hover:text-white disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={idx === groupItems.length - 1 || savingOrder}
              onClick={() => void handleReorderGroup(groupType, idx, idx + 1)}
              aria-label={`Move ${member.name} later`}
              className="p-0.5 hover:text-white disabled:opacity-30 disabled:pointer-events-none"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setEditingMember(member)}
            aria-label={`Edit ${member.name}`}
            className="absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/35 hover:bg-fuchsia-500/30"
          >
            <Pencil className="w-3 h-3" /> {!compactEdit && 'Edit'}
          </button>
        </>
      ),
    };
  };

  const renderPatronCard = (
    member: TeamMemberRecord,
    idx: number,
    groupItems: TeamMemberRecord[]
  ) => {
    const groupType = member.groupType;
    const { dragProps, overlayControls, highlightClass } = getReorderCardTools(
      member,
      groupType,
      idx,
      groupItems
    );
    return (
      <div
        key={member.id ?? `${groupType}-${member.name}`}
        {...dragProps}
        className={`relative stage-glass flex flex-col items-center text-center gap-4 p-6 sm:p-7 border border-white/10 rounded-2xl hover:border-amber-400/40 transition-colors ${highlightClass}`}
      >
        {overlayControls}
        <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden bg-[#131426] border-2 border-amber-400/35 shrink-0 shadow-lg shadow-black/40">
          <SafeImage
            src={member.image}
            alt={member.name}
            className="w-full h-full object-cover object-top"
            fallbackLabel={member.name}
          />
        </div>
        <div className="min-w-0 space-y-1">
          <p
            className={`text-xs font-semibold uppercase tracking-wider ${
              groupType === 'advisors' ? 'text-amber-300' : 'text-violet-300'
            }`}
          >
            {member.role}
          </p>
          <h3 className="font-display text-lg sm:text-xl font-bold text-white">{member.name}</h3>
          <p className="text-xs sm:text-sm text-slate-400">{member.dept}</p>
        </div>
      </div>
    );
  };

  const renderMemberGridSection = (
    title: string,
    groupType: 'students' | 'core',
    items: TeamMemberRecord[]
  ) => (
    <section className="space-y-6">
      <h2 className="font-display text-xl font-bold text-white pb-3 border-b border-white/10">
        {title}
      </h2>
      {items.length === 0 ? (
        <div className="p-6 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-center text-xs text-slate-400">
          No members in {title} yet — click Add Team Member or edit existing members in the admin panel.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map((member, idx) => {
            const { dragProps, overlayControls, highlightClass } = getReorderCardTools(
              member,
              groupType,
              idx,
              items,
              true
            );
            return (
              <div
                key={member.id ?? `${groupType}-${member.name}`}
                {...dragProps}
                className={`relative stage-glass p-5 border border-white/10 rounded-2xl flex flex-col items-center text-center space-y-3 hover:border-violet-400/40 transition-colors ${highlightClass}`}
              >
                {overlayControls}
                <div className="w-24 h-24 rounded-full overflow-hidden bg-[#131426] border-2 border-violet-400/30">
                  <SafeImage
                    src={member.image}
                    alt={member.name}
                    className="w-full h-full object-cover object-top"
                    fallbackLabel={member.name}
                  />
                </div>
                <div className="space-y-1 min-w-0 w-full">
                  <p className="text-xs font-semibold text-amber-300 leading-snug">{member.role}</p>
                  <h3 className="font-display text-base font-bold text-white">{member.name}</h3>
                  <p className="text-xs text-slate-400">{member.dept}</p>
                  {member.phone && (
                    <p className="inline-flex items-center justify-center gap-1 text-xs text-slate-300 tabular-nums pt-0.5">
                      <Phone className="w-3 h-3 text-violet-400" />
                      {member.phone}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-3 max-w-2xl">
          <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
            Organizing Committee
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
            Leadership & Student Secretariat
          </h1>
          <p className="text-sm sm:text-base text-slate-300">
            Faculty patrons, advisors, and student coordinators from the Institute of Science, Banaras Hindu University powering AAKANKSHA 2027.
          </p>
        </div>
        {editMode && (
          <button
            type="button"
            onClick={() => setEditingMember(null)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-950 bg-amber-400 rounded-xl hover:bg-amber-300 shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" /> Add Team Member
          </button>
        )}
      </div>

      {editMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-fuchsia-400/30 bg-fuchsia-500/10 text-xs text-slate-200">
          <span>
            Edit Mode active — drag &amp; drop cards (or use <strong className="text-white">◀ / ▶</strong>) within each section to reorder how members appear on the website.
          </span>
          {savingOrder ? (
            <span className="font-semibold text-amber-300">Saving order...</span>
          ) : orderNotice ? (
            <span
              className={`font-semibold ${
                orderNotice.type === 'err' ? 'text-rose-300' : 'text-emerald-300'
              }`}
            >
              {orderNotice.text}
            </span>
          ) : null}
        </div>
      )}

      {/* Institute Leadership & Advisors */}
      <section className="space-y-6">
        <h2 className="font-display text-xl font-bold text-white pb-3 border-b border-white/10">
          Institute of Science Patrons & Advisors
        </h2>
        {leadership.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {leadership.map((member, idx) => renderPatronCard(member, idx, leadership))}
          </div>
        )}
        {advisors.length > 0 && (
          <div
            className={
              advisors.length === 1
                ? 'max-w-md mx-auto'
                : 'grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-4xl mx-auto'
            }
          >
            {advisors.map((member, idx) => renderPatronCard(member, idx, advisors))}
          </div>
        )}
      </section>

      {/* Web Team */}
      {(webTeam.length > 0 || editMode) && (
        <section className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h2 className="font-display text-xl font-bold text-white inline-flex items-center gap-2">
              <Code2 className="w-5 h-5 text-violet-400" />
              Web Team
            </h2>
          </div>
          <div
            className={`grid gap-6 ${
              webTeam.length >= 3
                ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                : 'grid-cols-1 sm:grid-cols-2 max-w-4xl mx-auto'
            }`}
          >
            {webTeam.map((member, idx) => {
              const { dragProps, overlayControls, highlightClass } = getReorderCardTools(
                member,
                'web',
                idx,
                webTeam
              );
              return (
                <div
                  key={member.id ?? `${member.groupType}-${member.name}`}
                  {...dragProps}
                  className={`relative stage-glass flex flex-col items-center text-center gap-3.5 p-6 border border-white/10 rounded-2xl hover:border-violet-400/40 transition-colors ${highlightClass}`}
                >
                  {overlayControls}
                  <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-gradient-to-br from-violet-600/30 to-fuchsia-600/20 border-2 border-violet-400/35 shrink-0 flex items-center justify-center shadow-lg shadow-black/40">
                    {member.image ? (
                      <SafeImage
                        src={member.image}
                        alt={member.name}
                        className="w-full h-full object-cover object-top"
                        fallbackLabel={member.name}
                      />
                    ) : (
                      <span className="font-display text-xl font-bold text-amber-300 tracking-wide">
                        {getInitials(member.name)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-semibold text-violet-300 uppercase tracking-wider">
                      {member.role}
                    </p>
                    <h3 className="font-display text-lg font-bold text-white">{member.name}</h3>
                    <p className="text-xs sm:text-sm text-slate-400">{member.dept}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Coordinators */}
      {(students.length > 0 || editMode) &&
        renderMemberGridSection('Coordinators', 'students', students)}


      {/* Core Team */}
      {(coreTeam.length > 0 || editMode) &&
        renderMemberGridSection('Core Team', 'core', coreTeam)}

      {editingMember !== undefined && (
        <TeamMemberEditModal member={editingMember} onClose={() => setEditingMember(undefined)} />
      )}
    </div>
  );
}
