import { describe, expect, it } from 'vitest';
import { clampToMap } from '@/shared/math/cameraBounds';
import { gridToScreen } from '@/shared/math/isometric';

describe('camera', () => {
  it('keeps the middle of the screen over the island', () => {
    const inside = gridToScreen(10, 20);
    expect(clampToMap(inside, 96, 64)).toEqual(inside);
    // far out to the east is open sea: pulled back to the island's east corner
    expect(clampToMap({ x: 7200, y: 1500 }, 96, 64)).toEqual(gridToScreen(96, 0));
    expect(clampToMap({ x: 0, y: -900 }, 96, 64)).toEqual(gridToScreen(0, 0));
  });
});
