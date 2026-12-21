import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TILE_HEIGHT,
  DEFAULT_TILE_WIDTH,
  gridToScreen,
  screenToGrid,
  screenToTile,
} from '@/shared/math/isometric';

describe('isometric coordinate transforms', () => {
  it('maps origin (0, 0) to screen (0, 0)', () => {
    expect(gridToScreen(0, 0)).toEqual({ x: 0, y: 0 });
  });

  it('uses 2:1 tile ratio for orthogonal steps', () => {
    expect(gridToScreen(1, 0)).toEqual({
      x: DEFAULT_TILE_WIDTH / 2,
      y: DEFAULT_TILE_HEIGHT / 2,
    });
    expect(gridToScreen(0, 1)).toEqual({
      x: -DEFAULT_TILE_WIDTH / 2,
      y: DEFAULT_TILE_HEIGHT / 2,
    });
  });

  it('round-trips gridToScreen and screenToGrid', () => {
    const cases = [
      { x: 0, y: 0 },
      { x: 4, y: 7 },
      { x: 12, y: 3 },
      { x: -2, y: 5 },
    ];
    for (const pt of cases) {
      const screen = gridToScreen(pt.x, pt.y);
      const back = screenToGrid(screen.x, screen.y);
      expect(back.x).toBeCloseTo(pt.x, 10);
      expect(back.y).toBeCloseTo(pt.y, 10);
    }
  });

  it('floors fractional coordinates in screenToTile', () => {
    const center = gridToScreen(3.5, 2.5);
    expect(screenToTile(center.x, center.y)).toEqual({ x: 3, y: 2 });
  });
});
