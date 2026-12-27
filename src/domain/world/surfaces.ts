/** Ground the player lays tile by tile: the road kinds, the river and the station's track. A road or track laid over a river is a bridge. */
import type { TerrainType } from './types';

export const ROAD_KINDS = ['road', 'road_dirt', 'road_plank', 'road_stone', 'road_paving', 'road_asphalt'] as const;
export const SURFACE_KINDS = [...ROAD_KINDS, 'river', 'rail'] as const;
export type SurfaceKind = (typeof SURFACE_KINDS)[number];

export const isSurface = (id: string): id is SurfaceKind => (SURFACE_KINDS as readonly string[]).includes(id);

/** The player's track, on land or on its trestle over the river. */
export const isRail = (terrain: TerrainType | undefined): boolean => terrain === 'rail' || terrain === 'rail_bridge';

/** Anything walked and driven on: a road of any kind, or a bridge. */
export const isRoad = (terrain: TerrainType | undefined): boolean => terrain === 'bridge' || (ROAD_KINDS as readonly (string | undefined)[]).includes(terrain);

/**
 * The stretch of road a delivery rides: of the straight runs of road, the best of near to `near` and long,
 * ridden towards +x or +y (down the screen), `length` tiles at most. Null when no three tiles line up.
 */
export function roadRun(terrain: TerrainType[][], near: { x: number; y: number }, length = 10) {
  let best: { from: { x: number; y: number }; to: { x: number; y: number } } | null = null;
  let closest = Infinity;
  for (const [dx, dy] of [[0, 1], [1, 0]]) {
    terrain.forEach((row, y) => row.forEach((_, x) => {
      if (!isRoad(terrain[y][x]) || isRoad(terrain[y - dy]?.[x - dx])) return;
      let last = 0;
      while (isRoad(terrain[y + dy * (last + 1)]?.[x + dx * (last + 1)])) last++;
      if (last < 2) return;
      // start beside `near`, but with enough road still ahead to be seen riding
      const step = Math.max(0, Math.min(last - 2, dx ? near.x - x : near.y - y));
      const from = { x: x + dx * step, y: y + dy * step };
      const far = Math.hypot(from.x - near.x, from.y - near.y);
      if (far - Math.min(last - step, length) >= closest) return;
      const end = Math.min(last, step + length);
      closest = far - Math.min(last - step, length);
      best = { from, to: { x: x + dx * end, y: y + dy * end } };
    }));
  }
  return best as { from: { x: number; y: number }; to: { x: number; y: number } } | null;
}
