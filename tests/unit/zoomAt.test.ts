import { describe, expect, it } from 'vitest';
import { scrollAfterZoom } from '@/shared/math/zoomAt';

describe('zooming toward a point', () => {
  const view = { width: 1000, height: 600 };
  /** The world spot drawn at a screen position, for a camera that zooms about its middle. */
  const worldAt = (scroll: { x: number; y: number }, zoom: number, at: { x: number; y: number }) => ({
    x: scroll.x + view.width / 2 + (at.x - view.width / 2) / zoom,
    y: scroll.y + view.height / 2 + (at.y - view.height / 2) / zoom,
  });

  it('keeps the spot under the cursor where it is', () => {
    const scroll = { x: 40, y: -25 };
    const at = { x: 850, y: 90 };
    const before = worldAt(scroll, 1.2, at);
    const after = worldAt(scrollAfterZoom(scroll, view, at, 1.2, 2), 2, at);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });
});
