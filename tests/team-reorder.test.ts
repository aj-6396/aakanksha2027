import { describe, expect, it } from 'vitest';
import { TEAM_MEMBERS } from '../src/data/events';
import { TEAM_GROUP_SECTIONS, reorderIdsByIndex, reorderMembersByIds } from '../src/lib/teamReorder';

describe('teamReorder client helpers', () => {
  it('moves an element from one index to another without mutating the original array', () => {
    const initial = [10, 20, 30, 40];
    expect(reorderIdsByIndex(initial, 0, 2)).toEqual([20, 30, 10, 40]);
    expect(reorderIdsByIndex(initial, 3, 1)).toEqual([10, 40, 20, 30]);
    expect(initial).toEqual([10, 20, 30, 40]);
  });

  it('ignores out-of-range or no-op index moves', () => {
    const initial = [1, 2, 3];
    expect(reorderIdsByIndex(initial, 1, 1)).toBe(initial);
    expect(reorderIdsByIndex(initial, -1, 1)).toBe(initial);
    expect(reorderIdsByIndex(initial, 0, 5)).toBe(initial);
  });

  it('reorders member records according to orderedIds', () => {
    const members = [
      { id: 1, name: 'Alpha' },
      { id: 2, name: 'Beta' },
      { id: 3, name: 'Gamma' },
    ];
    expect(reorderMembersByIds(members, [3, 1, 2]).map((m) => m.name)).toEqual([
      'Gamma',
      'Alpha',
      'Beta',
    ]);
  });

  it('orders sections as leadership, advisors, coordinators, web team, and core team', () => {
    expect(TEAM_GROUP_SECTIONS.map((s) => s.key)).toEqual([
      'leadership',
      'advisors',
      'students',
      'web',
      'core',
    ]);
    expect(TEAM_MEMBERS.students.map((m) => m.name)).toEqual([
      'Vinay Kumar Maurya',
      'Rohan Raj',
      'Shivam Kumar Singh',
      'Vivek Kumar',
    ]);
    expect(TEAM_MEMBERS.core).toHaveLength(10);
    expect(TEAM_MEMBERS.core.some((m) => m.name === 'Vaishnavi Seth')).toBe(false);
  });
});
