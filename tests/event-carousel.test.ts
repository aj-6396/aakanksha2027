import { describe, expect, it } from 'vitest';
import { computeCoverflowTransform, getViewportLayout } from '../src/components/EventCarousel';

describe('EventCarousel coverflow transforms', () => {
  it('computes 3D inward-rotated transforms on desktop with flat center card', () => {
    const layout = getViewportLayout(1280);
    expect(layout.mode).toBe('desktop');
    expect(layout.cardWidthPx).toBeGreaterThanOrEqual(260);
    expect(layout.cardWidthPx).toBeLessThanOrEqual(300);
    expect(layout.gapPx).toBeGreaterThanOrEqual(24);
    expect(layout.gapPx).toBeLessThanOrEqual(32);

    const center = computeCoverflowTransform({ offset: 0, ...layout, reducedMotion: false });
    expect(center.rotateY).toBe(0);
    expect(center.scale).toBe(1);
    expect(center.x).toBe(0);

    const left = computeCoverflowTransform({ offset: -1, ...layout, reducedMotion: false });
    const right = computeCoverflowTransform({ offset: 1, ...layout, reducedMotion: false });
    expect(left.rotateY).toBeGreaterThanOrEqual(60);
    expect(left.rotateY).toBeLessThanOrEqual(70);
    expect(right.rotateY).toBeLessThanOrEqual(-60);
    expect(right.rotateY).toBeGreaterThanOrEqual(-70);
    expect(left.scale).toBeLessThan(1);
    expect(left.x).toBeLessThan(0);
    expect(right.x).toBeGreaterThan(0);
  });

  it('shows 1 front card and 2 angled side cards on tablet, and ~72% width slider on mobile', () => {
    const tablet = getViewportLayout(800);
    expect(tablet.mode).toBe('tablet');
    expect(computeCoverflowTransform({ offset: 1, ...tablet, reducedMotion: false }).visible).toBe(true);
    expect(computeCoverflowTransform({ offset: 2, ...tablet, reducedMotion: false }).visible).toBe(false);

    const mobile = getViewportLayout(390);
    expect(mobile.mode).toBe('mobile');
    expect(mobile.cardWidthPx).toBe(Math.round(390 * 0.72));
    expect(computeCoverflowTransform({ offset: 1, ...mobile, reducedMotion: false }).visible).toBe(true);
    expect(computeCoverflowTransform({ offset: 1, ...mobile, reducedMotion: false }).rotateY).toBe(0);
  });

  it('removes all 3D rotation and scaling when prefers-reduced-motion is enabled', () => {
    const desktop = getViewportLayout(1280);
    for (const offset of [-2, -1, 0, 1, 2]) {
      const t = computeCoverflowTransform({ offset, ...desktop, reducedMotion: true });
      expect(t.rotateY).toBe(0);
      expect(t.scale).toBe(1);
    }
  });
});
