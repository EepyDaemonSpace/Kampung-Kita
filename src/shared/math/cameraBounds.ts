import { gridToScreen } from '@/shared/math/isometric';

interface Built {
  originX: number;
  originY: number;
  footprint: { width: number; height: number };
}

/** The tile in the middle of everything built, or the starting camp when nothing stands. */
export function townCentre(buildings: readonly Built[]): { x: number; y: number } {
  if (buildings.length === 0) return { x: 5, y: 5 };
  const minX = Math.min(...buildings.map((b) => b.originX));
  const minY = Math.min(...buildings.map((b) => b.originY));
  const maxX = Math.max(...buildings.map((b) => b.originX + b.footprint.width));
  const maxY = Math.max(...buildings.map((b) => b.originY + b.footprint.height));
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

/** The nearest screen point over the island, so dragging never leaves only sea in view. */
export function clampToMap(point: { x: number; y: number }, width: number, height: number): { x: number; y: number } {
  const origin = gridToScreen(0, 0);
  const tile = gridToScreen(1, 0); // half a tile across and down
  const across = (point.x - origin.x) / (tile.x - origin.x);
  const down = (point.y - origin.y) / (tile.y - origin.y);
  const gx = (down + across) / 2;
  const gy = (down - across) / 2;
  const x = Math.max(0, Math.min(width, gx));
  const y = Math.max(0, Math.min(height, gy));
  return x === gx && y === gy ? point : gridToScreen(x, y);
}
