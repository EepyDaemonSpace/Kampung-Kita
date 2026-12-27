/**
 * How villagers move: along roads where they can, around buildings, with a rest at each stop.
 * Pure and deterministic; the caller supplies the random source. Positions are in tiles.
 */
import { isRoad } from '@/domain/world/surfaces';
import type { WorldState } from '@/domain/world/types';

export interface Tile {
  x: number;
  y: number;
}

export interface Villager {
  x: number;
  y: number;
  path: Tile[];
  /** Seconds left to rest before choosing somewhere new. */
  wait: number;
}

const ROAD_COST = 1;
const GROUND_COST = 4; // high enough that a short detour along a road wins
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

const occupied = (world: WorldState, x: number, y: number): boolean =>
  world.buildings.some(
    (b) =>
      x >= b.originX && x < b.originX + b.footprint.width && y >= b.originY && y < b.originY + b.footprint.height,
  );

export function isWalkable(world: WorldState, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= world.width || y >= world.height) return false;
  return world.unlockedCells[y][x] && world.terrain[y][x] !== 'water' && world.terrain[y][x] !== 'river' && world.terrain[y][x] !== 'rail_bridge' && !occupied(world, x, y);
}

/** Cheapest way from `from` to every reachable tile (Dijkstra with small integer costs). */
function explore(world: WorldState, from: Tile) {
  const key = (x: number, y: number) => y * world.width + x;
  const cost = new Map<number, number>([[key(from.x, from.y), 0]]);
  const previous = new Map<number, number>();
  const queue: number[][] = [[key(from.x, from.y)]];
  for (let c = 0; c < queue.length; c++) {
    for (const at of queue[c] ?? []) {
      if (cost.get(at) !== c) continue; // a cheaper way here was found already
      const x = at % world.width;
      const y = Math.floor(at / world.width);
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!isWalkable(world, nx, ny)) continue;
        const next = c + (isRoad(world.terrain[ny][nx]) ? ROAD_COST : GROUND_COST);
        const k = key(nx, ny);
        if (next < (cost.get(k) ?? Infinity)) {
          cost.set(k, next);
          previous.set(k, at);
          (queue[next] ??= []).push(k);
        }
      }
    }
  }
  return { key, previous, reachable: [...cost.keys()] };
}

function trace(world: WorldState, previous: Map<number, number>, start: number, goal: number): Tile[] {
  const path: Tile[] = [];
  for (let at = goal; at !== start; at = previous.get(at)!) {
    path.push({ x: at % world.width, y: Math.floor(at / world.width) });
  }
  return path.reverse();
}

/** Tiles to step through, ending on `to`; null when there is no way. */
export function findPath(world: WorldState, from: Tile, to: Tile): Tile[] | null {
  const { key, previous } = explore(world, from);
  const goal = key(to.x, to.y);
  return previous.has(goal) ? trace(world, previous, key(from.x, from.y), goal) : null;
}

/** A path to somewhere worth visiting: roads and doorsteps are favoured over open ground. */
function wander(world: WorldState, from: Tile, random: () => number): Tile[] {
  const { key, previous } = explore(world, from);
  const spots = [...previous.keys()].map((k) => {
    const x = k % world.width;
    const y = Math.floor(k / world.width);
    const lively = isRoad(world.terrain[y][x]) || NEIGHBOURS.some(([dx, dy]) => occupied(world, x + dx, y + dy));
    return { k, weight: lively ? 4 : 1 };
  });
  let pick = random() * spots.reduce((sum, s) => sum + s.weight, 0);
  const chosen = spots.find((s) => (pick -= s.weight) < 0) ?? spots.at(-1);
  return chosen ? trace(world, previous, key(from.x, from.y), chosen.k) : [];
}

/** The closest walkable tile, for a villager who has just been built over. */
export function nearestWalkable(world: WorldState, from: Tile): Tile | null {
  for (let radius = 1; radius < Math.max(world.width, world.height); radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      const dx = radius - Math.abs(dy);
      for (const x of dx === 0 ? [from.x] : [from.x + dx, from.x - dx]) {
        if (isWalkable(world, x, from.y + dy)) return { x, y: from.y + dy };
      }
    }
  }
  return null;
}

/** Advances one villager by `seconds` at `speed` tiles a second. */
export function stepVillager(
  villager: Villager,
  world: WorldState,
  seconds: number,
  speed: number,
  random: () => number,
): Villager {
  const here = { x: Math.round(villager.x), y: Math.round(villager.y) };
  if (!isWalkable(world, here.x, here.y)) {
    const out = nearestWalkable(world, here);
    return out ? { ...out, path: [], wait: 0.5 } : villager;
  }
  if (villager.path.length === 0) {
    if (villager.wait > 0) return { ...villager, wait: villager.wait - seconds };
    return { ...villager, x: here.x, y: here.y, path: wander(world, here, random) };
  }

  let { x, y } = villager;
  let path = villager.path;
  let budget = speed * seconds;
  while (budget > 0 && path.length > 0) {
    const next = path[0];
    if (!isWalkable(world, next.x, next.y)) {
      path = []; // something was built across the way: think again
      break;
    }
    const distance = Math.hypot(next.x - x, next.y - y);
    if (distance <= budget) {
      ({ x, y } = next);
      path = path.slice(1);
      budget -= distance;
    } else {
      x += ((next.x - x) / distance) * budget;
      y += ((next.y - y) / distance) * budget;
      budget = 0;
    }
  }
  return { x, y, path, wait: path.length === 0 ? 1 + random() * 2 : 0 };
}

/**
 * Which frame of a walk sheet to show: it advances with distance covered, so feet do not slide
 * when the speed changes. Standing villagers use frame 1, the legs-together pose.
 */
export function walkFrame(tiles: number, walking: boolean, framesPerTile: number, frames: number): number {
  // the cell after the cycle is the standing pose
  return walking ? Math.floor(tiles * framesPerTile + 1e-9) % frames : frames;
}
