/** Production buildings grow from level 1 to 5: faster, and more hands to run them (GDD v4 §4.1). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { queueStart, isBuilt, extraBuilders } from '@/domain/town/construction';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';

const U = ECONOMY.upgrades;

const PENS = new Set<string>(Object.values(ECONOMY.animals).map((a) => a.building));

/** Workshops, animal pens and the woodcutter's hut grow; a pen's animals work faster, a workshop's batches do, the hut's cutters are quicker and more. */
export const canUpgrade = (building: PlacedBuilding): boolean =>
  (building.definitionId in ECONOMY.workshops || PENS.has(building.definitionId) || building.definitionId === 'rumah_penebang') && building.level < U.maxLevel;

/** Queue places a workshop's level adds: one at each level the table names. */
export const upgradeSlots = (building: PlacedBuilding | undefined): number => (building ? U.slotAtLevels.filter((at) => building.level >= at).length : 0);

/** The highest level the player's own level allows. */
export const levelAllowed = (playerLevel: number): number => U.levels.filter((at) => playerLevel >= at).length + 1;

export function upgradeCost(building: PlacedBuilding): { koin: number; materials: Record<string, number>; minutes: number } {
  const step = building.level;
  return { koin: U.koinPerStep * step * step, materials: { paku: step, papan: step, genteng: step }, minutes: U.minutesPerStep * step };
}

/** Each level above the first takes a little off every batch. */
export const upgradeSpeed = (building: PlacedBuilding | undefined): number => (building ? 1 - U.fasterPerLevel * (building.level - 1) : 1);

export type UpgradeError = 'BUILDING_NOT_FOUND' | 'LOCKED' | 'UNDER_CONSTRUCTION' | 'INSUFFICIENT_CURRENCY' | 'INSUFFICIENT_INPUTS' | 'FACTORY_NOT_IDLE';

export function upgradeBuilding(state: GameState, instanceId: string): { ok: boolean; state: GameState; error?: UpgradeError } {
  const fail = (error: UpgradeError) => ({ ok: false, state, error });
  const building = state.world.buildings.find((b) => b.instanceId === instanceId);
  if (!building || !canUpgrade(building)) return fail('BUILDING_NOT_FOUND');
  if (building.level >= levelAllowed(state.level)) return fail('LOCKED');
  if (!isBuilt(building, state.lastSimAt)) return fail('UNDER_CONSTRUCTION');
  // the builders take the place over, so its queue must be empty and its animals not at work
  if (state.factories.some((f) => f.buildingInstanceId === instanceId && f.jobs.length > 0)) return fail('FACTORY_NOT_IDLE');
  if (state.livestock.some((l) => l.buildingInstanceId === instanceId && l.animals.some((a) => a.status !== 'IDLE'))) return fail('FACTORY_NOT_IDLE');
  const cost = upgradeCost(building);
  if (state.currency < cost.koin) return fail('INSUFFICIENT_CURRENCY');
  const materials = { ...state.materials };
  for (const [id, amount] of Object.entries(cost.materials)) {
    if ((materials[id] ?? 0) < amount) return fail('INSUFFICIENT_INPUTS');
    materials[id] -= amount;
  }
  const grown = { ...building, spent: undefined, level: building.level + 1, readyAt: queueStart(state.world.buildings, state.lastSimAt, extraBuilders(state)) + cost.minutes * 60_000 };
  return {
    ok: true,
    state: {
      ...state,
      currency: state.currency - cost.koin,
      materials,
      world: { ...state.world, buildings: state.world.buildings.map((b) => (b === building ? grown : b)) },
    },
  };
}
