/**
 * Opening new land by logging it (design/gdd/forest-logging.md). The land outside the camp is
 * forest in 2x2 patches; a woodcutter chops one on a timer and the player hauls the wood out,
 * which opens the patch. No koin, level or population is asked. Pure and deterministic.
 */
import { ECONOMY } from '@/data/balance/economy';
import { random } from '@/domain/orders/orders';
import { isBuilt } from '@/domain/town/construction';
import type { GameState } from '@/domain/world/starterWorld';
import type { TerrainType, WorldState } from '@/domain/world/types';

export const PATCH = 2;
const F = ECONOMY.forest;

export type PatchType = keyof typeof F.patches;
export type Axe = 1 | 2 | 3;
export interface LoggingJob {
  /** `px,py` in patches. */
  patch: string;
  readyAt: number;
}

export type LoggingError =
  | 'OFF_LAND'
  | 'ALREADY_OPEN'
  | 'BEING_LOGGED'
  | 'NOT_BESIDE_LAND'
  | 'NEEDS_TOOL'
  | 'NO_WOODCUTTER'
  | 'NOT_LOGGING'
  | 'NOT_READY'
  | 'INSUFFICIENT_INPUTS'
  | 'AXE_AT_BEST'
  | 'NEEDS_HUT'
  | 'TOOL_OWNED'
  | 'UNKNOWN_TOOL'
  | 'FOREST_LEFT';

export const patchKey = (px: number, py: number): string => `${px},${py}`;
export const patchAt = (x: number, y: number) => ({ px: Math.floor(x / PATCH), py: Math.floor(y / PATCH) });

/** A repeatable number for one patch of one save. */
const roll = (seed: number, px: number, py: number, salt: number): number =>
  random((seed ^ Math.imul(px + 1, 0x27d4eb2d) ^ Math.imul(py + 1, 0x165667b1) ^ Math.imul(salt, 0x9e3779b1)) >>> 0)();

export function patchType(seed: number, px: number, py: number): PatchType {
  // bush beside the first camp (6x6 now, 10x10 in older towns), so logging can always start
  if (((px === 3 || px === 5) && py < 3) || ((px === 1 || px === 2) && py === 3)) return 'semak';
  let left = roll(seed, px, py, 1);
  for (const [type, patch] of Object.entries(F.patches)) {
    left -= patch.share;
    if (left < 0) return type as PatchType;
  }
  return 'batu';
}

export const isFertile = (seed: number, px: number, py: number): boolean => roll(seed, px, py, 2) < F.fertileChance;

const tiles = (px: number, py: number) =>
  [0, 1].flatMap((dy) => [0, 1].map((dx) => ({ x: px * PATCH + dx, y: py * PATCH + dy })));

/** The woodcutter's huts that stand finished, and are not being upgraded. */
const huts = (world: WorldState, now: number) => world.buildings.filter((b) => b.definitionId === 'rumah_penebang' && isBuilt(b, now));

/**
 * How many patches may be logged at once: the camp's own cutter, a cutter for every hut as soon as it is placed,
 * and one more at each hut level the table names (`forest.hut.extraAtLevels`) once that hut is finished. A hut
 * being upgraded keeps its own cutter and gives the extra ones back when it is done. `now` tells finished from not.
 */
export const woodcutters = (world: WorldState, extra = false, now = Number.MAX_SAFE_INTEGER): number =>
  Math.min(
    F.woodcuttersMax,
    F.woodcutters +
      (extra ? 1 : 0) +
      world.buildings
        .filter((b) => b.definitionId === 'rumah_penebang')
        .reduce((sum, h) => sum + 1 + (isBuilt(h, now) ? F.hut.extraAtLevels.filter((at) => h.level >= at).length : 0), 0),
  );

/** The best hut quickens every patch, a little more at each level. A multiplier on the time. */
export const hutSpeed = (world: WorldState, now = Number.MAX_SAFE_INTEGER): number =>
  1 - F.hut.fasterPerLevel * Math.max(0, Math.max(1, ...huts(world, now).map((h) => h.level)) - 1);

type Tools = Record<string, { cost: Record<string, number>; patches: string[]; gives: string; yieldPlus: number; faster?: number }>;
const TOOLS = F.tools as Tools;
const owned = (state: Pick<GameState, 'tools'>, type: string) => Object.entries(TOOLS).filter(([id, tool]) => state.tools.includes(id) && tool.patches.includes(type));

/** What a patch gives with the tools the village owns: the saw and the crowbar add to what comes out. */
export function yieldsOf(state: Pick<GameState, 'tools'>, type: PatchType): Record<string, number> {
  const out = { ...(F.patches[type].yields as Record<string, number>) };
  for (const [, tool] of owned(state, type)) out[tool.gives] = (out[tool.gives] ?? 0) + tool.yieldPlus;
  return out;
}

/** How long a patch of this kind takes: the axe, the best hut and the tools, each a multiplier. */
export const patchMs = (state: Pick<GameState, 'axe' | 'tools' | 'world'>, type: PatchType, now = Number.MAX_SAFE_INTEGER): number =>
  loggingMs(type, state.axe) * hutSpeed(state.world, now) * owned(state, type).reduce((speed, [, tool]) => speed * (1 - (tool.faster ?? 0)), 1);

/** Buys a tool at the hut; one is owned for good. */
export function buyTool(state: GameState, id: string): Result {
  const tool = TOOLS[id];
  if (!tool) return { ok: false, error: 'UNKNOWN_TOOL' };
  if (huts(state.world, state.lastSimAt).length === 0) return { ok: false, error: 'NEEDS_HUT' };
  if (state.tools.includes(id)) return { ok: false, error: 'TOOL_OWNED' };
  const materials = { ...state.materials };
  for (const [item, amount] of Object.entries(tool.cost)) {
    if ((materials[item] ?? 0) < amount) return { ok: false, error: 'INSUFFICIENT_INPUTS' };
    materials[item] -= amount;
  }
  return { ok: true, state: { ...state, materials, tools: [...state.tools, id] } };
}

/** Why this patch cannot be started, or null when it can. */
export function patchBlocker(state: GameState, px: number, py: number): LoggingError | null {
  const { world } = state;
  // the outer two rows of the map are sea
  if (px < 0 || py < 0 || (px + 1) * PATCH > world.width - 2 || (py + 1) * PATCH > world.height - 2) return 'OFF_LAND';
  const own = tiles(px, py);
  if (own.every((t) => world.unlockedCells[t.y][t.x])) return 'ALREADY_OPEN';
  if (state.logging.some((job) => job.patch === patchKey(px, py))) return 'BEING_LOGGED';
  const beside = own.some((t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => world.unlockedCells[t.y + dy]?.[t.x + dx]));
  if (!beside) return 'NOT_BESIDE_LAND';
  // the other tools are owned from the start; only old trees wait for a sharper axe
  if (F.patches[patchType(state.orderSeed, px, py)].needs === 'kapak_tajam' && state.axe < 2) return 'NEEDS_TOOL';
  if (state.logging.length >= woodcutters(world, state.extraCrew, state.lastSimAt)) return 'NO_WOODCUTTER';
  return null;
}

export const loggingMs = (type: PatchType, axe: Axe): number =>
  F.patches[type].minutes * (axe === 3 ? 1 - F.toolUpgrades.kapak_besar.speed : 1) * 60_000;

/** How long chopping this patch takes now: the very first falls in seconds, so a new player is not left waiting. */
export function chopMs(state: GameState, px: number, py: number): number {
  const first = state.logging.length === 0 && state.world.unlockedCells.reduce((sum, row) => sum + row.filter(Boolean).length, 0) === ECONOMY.founding.camp ** 2;
  return first ? ECONOMY.founding.firstChopSeconds * 1000 : patchMs(state, patchType(state.orderSeed, px, py), state.lastSimAt);
}

type Result = { ok: true; state: GameState } | { ok: false; error: LoggingError };

export function startLogging(state: GameState, px: number, py: number, nowMs: number): Result {
  const error = patchBlocker(state, px, py);
  if (error) return { ok: false, error };
  const readyAt = nowMs + chopMs(state, px, py);
  return { ok: true, state: { ...state, logging: [...state.logging, { patch: patchKey(px, py), readyAt }] } };
}

/** The job that is not a patch: loggers out in the hills, past the edge of the map. */
export const HILLS = 'hills';

/** Whether every patch of land has been logged. */
export function forestGone(world: WorldState): boolean {
  // the outer two rows of the map are sea, and a half patch beside them is never logged
  const width = Math.floor((world.width - 2) / PATCH) * PATCH;
  const height = Math.floor((world.height - 2) / PATCH) * PATCH;
  return world.unlockedCells.slice(0, height).every((row) => row.slice(0, width).every(Boolean));
}

/** How long a trip to the hills takes: the best hut quickens it, as it does a patch. */
export const hillsMs = (world: WorldState, now = Number.MAX_SAFE_INTEGER): number => F.hills.minutes * 60_000 * hutSpeed(world, now);

/** Once no forest is left, hut loggers fetch bamboo and stone, so neither ever runs out for good. */
export function startGathering(state: GameState, nowMs: number): Result {
  if (!forestGone(state.world)) return { ok: false, error: 'FOREST_LEFT' };
  if (huts(state.world, nowMs).length === 0) return { ok: false, error: 'NEEDS_HUT' };
  if (state.logging.length >= woodcutters(state.world, state.extraCrew, nowMs)) return { ok: false, error: 'NO_WOODCUTTER' };
  const readyAt = nowMs + hillsMs(state.world, nowMs);
  return { ok: true, state: { ...state, logging: [...state.logging, { patch: HILLS, readyAt }] } };
}

/** Brings home one party that is back. */
export function haulGathering(state: GameState, nowMs: number): Result {
  const parties = state.logging.filter((j) => j.patch === HILLS);
  if (parties.length === 0) return { ok: false, error: 'NOT_LOGGING' };
  const job = parties.find((j) => j.readyAt <= nowMs);
  if (!job) return { ok: false, error: 'NOT_READY' };
  const materials = { ...state.materials };
  for (const [id, amount] of Object.entries(F.hills.yields)) materials[id] = (materials[id] ?? 0) + amount;
  return { ok: true, state: { ...state, materials, logging: state.logging.filter((j) => j !== job) } };
}

/** Takes the wood of a finished patch and opens its land. */
export function haulLogs(state: GameState, px: number, py: number, nowMs: number): Result {
  const job = state.logging.find((j) => j.patch === patchKey(px, py));
  if (!job) return { ok: false, error: 'NOT_LOGGING' };
  if (job.readyAt > nowMs) return { ok: false, error: 'NOT_READY' };

  const type = patchType(state.orderSeed, px, py);
  const materials = { ...state.materials };
  Object.entries(yieldsOf(state, type)).forEach(([id, amount], i) => {
    // a fraction is the chance of one more
    const found = Math.floor(amount) + (roll(state.orderSeed, px, py, 10 + i) < amount % 1 ? 1 : 0);
    if (found) materials[id] = (materials[id] ?? 0) + found;
  });

  const fertile = isFertile(state.orderSeed, px, py);
  const unlockedCells = state.world.unlockedCells.map((row) => [...row]);
  const terrain: TerrainType[][] = state.world.terrain.map((row) => [...row]);
  for (const { x, y } of tiles(px, py)) {
    unlockedCells[y][x] = true;
    if (fertile && terrain[y][x] === 'grass') terrain[y][x] = 'fertile';
  }

  return {
    ok: true,
    state: {
      ...state,
      materials,
      logging: state.logging.filter((j) => j !== job),
      world: { ...state.world, unlockedCells, terrain },
    },
  };
}

/** The next axe: sharpened to fell old trees, then bigger to work faster. */
export function axeUpgrade(axe: Axe): { kayu: number; parang: number } | null {
  const next = axe === 1 ? F.toolUpgrades.kapak_tajam : axe === 2 ? F.toolUpgrades.kapak_besar : null;
  return next && { kayu: next.kayu, parang: next.parang };
}

export function sharpenAxe(state: GameState): Result {
  const cost = axeUpgrade(state.axe);
  if (!cost) return { ok: false, error: 'AXE_AT_BEST' };
  const materials = { ...state.materials };
  for (const [id, amount] of Object.entries(cost)) {
    if ((materials[id] ?? 0) < amount) return { ok: false, error: 'INSUFFICIENT_INPUTS' };
    materials[id] -= amount;
  }
  return { ok: true, state: { ...state, materials, axe: (state.axe + 1) as Axe } };
}
