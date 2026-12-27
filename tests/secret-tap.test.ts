import { describe, expect, it } from 'vitest';
import { registerSecretTap } from '../src/lib/secretTap';

describe('registerSecretTap', () => {
  it('triggers on 5 quick taps within window and resets state', () => {
    let state: number[] = [];
    for (let i = 0; i < 4; i++) {
      const res = registerSecretTap(state, 1000 + i * 200);
      expect(res.triggered).toBe(false);
      state = res.timestamps;
    }

    const fifth = registerSecretTap(state, 1800);
    expect(fifth.triggered).toBe(true);
    expect(fifth.timestamps).toEqual([]);
  });

  it('expires older taps outside the rolling window so accidental clicks do not trigger', () => {
    let state: number[] = [];
    for (let i = 0; i < 3; i++) {
      state = registerSecretTap(state, 1000 + i * 100).timestamps;
    }

    // 4 seconds later, old taps are pruned and 2 more taps do not reach 5
    const fourth = registerSecretTap(state, 6000);
    expect(fourth.triggered).toBe(false);
    expect(fourth.timestamps).toEqual([6000]);

    const fifth = registerSecretTap(fourth.timestamps, 6200);
    expect(fifth.triggered).toBe(false);
    expect(fifth.timestamps).toEqual([6000, 6200]);
  });
});
