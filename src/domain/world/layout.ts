/** Rearranging the town: the move and turn rules, and the draft build mode works on (GDD v4 §4.11). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { isBuilt } from '@/domain/town/construction';
import { validateMove } from '@/domain/world/placement';
import type { PlacementErrorCode, WorldState } from '@/domain/world/types';

export type LayoutError = PlacementErrorCode | 'BUILDING_NOT_FOUND' | 'UNDER_CONSTRUCTION';
export type LayoutResult = { ok: true; world: WorldState } | { ok: false; error: LayoutError };

export function moveBuilding(world: WorldState, instanceId: string, originX: number, originY: number): LayoutResult {
  const building = world.buildings.find((b) => b.instanceId === instanceId);
  const def = building && STARTER_BUILDINGS[building.definitionId];
  if (!building || !def) return { ok: false, error: 'BUILDING_NOT_FOUND' };
  const check = validateMove(world, { ...def, footprint: building.footprint }, instanceId, originX, originY);
  if (!check.valid) return { ok: false, error: check.error! };
  const buildings = world.buildings.map((b) => (b === building ? { ...b, originX, originY } : b));
  return { ok: true, world: { ...world, buildings } };
}

/** Mirrors a building; a long one turns its footprint too, so that must still fit. */
export function turnBuilding(world: WorldState, instanceId: string): LayoutResult {
  const building = world.buildings.find((b) => b.instanceId === instanceId);
  const def = building && STARTER_BUILDINGS[building.definitionId];
  if (!building || !def) return { ok: false, error: 'BUILDING_NOT_FOUND' };
  const footprint = { width: building.footprint.height, height: building.footprint.width };
  if (footprint.width !== footprint.height) {
    const check = validateMove(world, { ...def, footprint }, instanceId, building.originX, building.originY);
    if (!check.valid) return { ok: false, error: check.error! };
  }
  const buildings = world.buildings.map((b) => (b === building ? { ...b, footprint, flipped: !b.flipped } : b));
  return { ok: true, world: { ...world, buildings } };
}

/** A copy of the layout to play with. Never saved: nothing counts until build mode commits it. */
export interface Draft {
  entry: WorldState;
  world: WorldState;
  past: WorldState[];
  future: WorldState[];
}

export type DraftResult = { ok: true; draft: Draft } | { ok: false; error: LayoutError };

export const openDraft = (world: WorldState): Draft => ({ entry: world, world, past: [], future: [] });

function step(draft: Draft, instanceId: string, now: number, rule: (world: WorldState) => LayoutResult): DraftResult {
  const building = draft.world.buildings.find((b) => b.instanceId === instanceId);
  if (building && !isBuilt(building, now)) return { ok: false, error: 'UNDER_CONSTRUCTION' };
  const result = rule(draft.world);
  if (!result.ok) return result;
  const past = [...draft.past, draft.world].slice(-ECONOMY.buildMode.undoDepth);
  return { ok: true, draft: { ...draft, world: result.world, past, future: [] } };
}

export const move = (draft: Draft, instanceId: string, x: number, y: number, now: number): DraftResult =>
  step(draft, instanceId, now, (world) => moveBuilding(world, instanceId, x, y));

export const turn = (draft: Draft, instanceId: string, now: number): DraftResult =>
  step(draft, instanceId, now, (world) => turnBuilding(world, instanceId));

export function undo(draft: Draft): Draft {
  const world = draft.past.at(-1);
  return world ? { ...draft, world, past: draft.past.slice(0, -1), future: [draft.world, ...draft.future] } : draft;
}

export function redo(draft: Draft): Draft {
  const [world, ...future] = draft.future;
  return world ? { ...draft, world, past: [...draft.past, draft.world], future } : draft;
}

/** The layout as it was on entering. */
export const cancelDraft = (draft: Draft): WorldState => draft.entry;
