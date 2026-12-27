import { describe, expect, it } from 'vitest';
import { reorderIdsByIndex, reorderMembersByIds } from '../src/lib/teamReorder';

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
});
