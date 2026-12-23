/** Rearranging the town: the move and turn rules (GDD v4 §4.11). Pure. */
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { validateMove } from '@/domain/world/placement';
import type { PlacementErrorCode, WorldState } from '@/domain/world/types';

export type LayoutError = PlacementErrorCode | 'BUILDING_NOT_FOUND';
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
