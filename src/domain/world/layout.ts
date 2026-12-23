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

/** Moves several by the same amount: all fit, or none moves. They may take each other's places. */
export function moveGroup(world: WorldState, instanceIds: string[], dx: number, dy: number): LayoutResult {
  const group = world.buildings.filter((b) => instanceIds.includes(b.instanceId));
  if (!group.length) return { ok: false, error: 'BUILDING_NOT_FOUND' };
  let placed: WorldState = { ...world, buildings: world.buildings.filter((b) => !instanceIds.includes(b.instanceId)) };
  for (const building of group) {
    const def = STARTER_BUILDINGS[building.definitionId];
    const moved = { ...building, originX: building.originX + dx, originY: building.originY + dy };
    const check = validateMove(placed, { ...def, footprint: building.footprint }, building.instanceId, moved.originX, moved.originY);
    if (!check.valid) return { ok: false, error: check.error! };
    placed = { ...placed, buildings: [...placed.buildings, moved] };
  }
  // the list keeps its order: the oldest are staffed first
  const buildings = world.buildings.map((b) => placed.buildings.find((p) => p.instanceId === b.instanceId)!);
  return { ok: true, world: { ...world, buildings } };
}
