import type { TeamMemberRecord } from '../data/events';

export type TeamGroupType = TeamMemberRecord['groupType'];

export const TEAM_GROUP_SECTIONS: {
  key: TeamGroupType;
  label: string;
  hint: string;
}[] = [
  { key: 'leadership', label: 'Institute Leadership', hint: 'Shown at the top (Dean & Director)' },
  { key: 'advisors', label: 'Student Advisor', hint: 'Shown centered below leadership' },
  { key: 'students', label: 'Coordinators', hint: 'Shown after Student Advisor' },
  { key: 'web', label: 'Web Team', hint: 'Shown after Coordinators' },
  { key: 'core', label: 'Core Team', hint: 'Shown after Web Team' },
];

/** Returns a new ID list with the element at `fromIndex` moved to `toIndex`. */
export function reorderIdsByIndex(ids: number[], fromIndex: number, toIndex: number): number[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= ids.length ||
    toIndex >= ids.length ||
    fromIndex === toIndex
  ) {
    return ids;
  }
  const next = [...ids];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/** Reorders a list of team members by matching member IDs. */
export function reorderMembersByIds<T extends { id?: number }>(items: T[], orderedIds: number[]): T[] {
  const rank = new Map<number, number>();
  orderedIds.forEach((id, index) => rank.set(id, index));
  return [...items].sort((a, b) => {
    const ra = typeof a.id === 'number' && rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const rb = typeof b.id === 'number' && rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER;
    return ra - rb;
  });
}

/** Persists the reordered member IDs for a team section via the superadmin API. */
export async function saveTeamGroupOrder(
  token: string,
  groupType: TeamGroupType,
  orderedIds: number[]
): Promise<{
  ok: boolean;
  status: number;
  members?: TeamMemberRecord[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/admin/team/reorder', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ groupType, orderedIds }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      members?: TeamMemberRecord[];
      error?: string;
    };
    if (!res.ok) {
      return { ok: false, status: res.status, error: data.error || 'Could not save member order.' };
    }
    return { ok: true, status: res.status, members: data.members };
  } catch {
    return { ok: false, status: 0, error: 'Network error while saving member order.' };
  }
}
