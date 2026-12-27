/**
 * The line the player lays from a station's platform: one unbranched chain of `rail` tiles.
 * Design: docs/superpowers/specs/2026-12-27-station-railway-design.md
 */
import { isRail } from './surfaces';
import type { PlacedBuilding, WorldState } from './types';

export interface Cell {
  x: number;
  y: number;
}

const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const railsBy = (world: WorldState, x: number, y: number): Cell[] =>
  STEPS.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter((c) => isRail(world.terrain[c.y]?.[c.x]));
/** Where a line may start, the grand station first. */
export const stationsOf = (world: WorldState): PlacedBuilding[] =>
  ['landmark_stasiun', 'stasiun_kecil'].flatMap((id) => world.buildings.filter((b) => b.definitionId === id));

/** The platform is the station's +x side; a mirrored station has it on +y. */
const byPlatform = (s: PlacedBuilding, { x, y }: Cell): boolean =>
  s.flipped
    ? y === s.originY + s.footprint.height && x >= s.originX && x < s.originX + s.footprint.width
    : x === s.originX + s.footprint.width && y >= s.originY && y < s.originY + s.footprint.height;

/** The track from the platform outwards, in running order. Tiles cut off from the platform are not on it. */
export function railPath(world: WorldState): Cell[] {
  const rails = world.terrain.flatMap((row, y) => row.flatMap((t, x) => (isRail(t) ? [{ x, y }] : [])));
  // the first station with track at its platform; an end tile there, or failing that any tile there
  const starts = stationsOf(world)
    .map((s) => rails.filter((c) => byPlatform(s, c)).sort((a, b) => railsBy(world, a.x, a.y).length - railsBy(world, b.x, b.y).length))
    .find((found) => found.length) ?? [];
  if (!starts.length) return [];
  const path = [starts[0]];
  const seen = new Set([`${starts[0].x},${starts[0].y}`]);
  for (;;) {
    const end = path[path.length - 1];
    const next = railsBy(world, end.x, end.y).find((c) => !seen.has(`${c.x},${c.y}`));
    if (!next) return path;
    seen.add(`${next.x},${next.y}`);
    path.push(next);
  }
}

/** Why a rail may not be laid here, or null: it must carry the line on from an end, never branch off it. */
export function railError(world: WorldState, x: number, y: number): 'NO_STATION' | 'RAIL_NOT_CONNECTED' | 'RAIL_JUNCTION' | null {
  const stations = stationsOf(world);
  if (!stations.length) return 'NO_STATION';
  const near = railsBy(world, x, y);
  if (near.length > 2 || near.some((c) => railsBy(world, c.x, c.y).length > 1)) return 'RAIL_JUNCTION';
  const path = railPath(world);
  const end = path[path.length - 1];
  const joined = end ? near.some((c) => c.x === end.x && c.y === end.y) : stations.some((s) => byPlatform(s, { x, y }));
  return joined ? null : 'RAIL_NOT_CONNECTED';
}

/** Where the train's platform end is, in tiles out, and whether it is heading home: it waits at each end facing the way it will go. */
export function trainAt(length: number, timeMs: number, { speed, waitMs }: { speed: number; waitMs: number }): { head: number; back: boolean } {
  const run = (length / speed) * 1000;
  const t = timeMs % (2 * (waitMs + run));
  if (t < waitMs) return { head: 0, back: false };
  if (t < waitMs + run) return { head: ((t - waitMs) / run) * length, back: false };
  if (t < 2 * waitMs + run) return { head: length, back: true };
  return { head: length - ((t - 2 * waitMs - run) / run) * length, back: true };
}
