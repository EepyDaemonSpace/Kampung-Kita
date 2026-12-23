/** The Gudang Bangun: buildings taken off the map to place again later (GDD v4 §4.11). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import type { CropPlotState } from '@/domain/farming/farming';
import type { LivestockState } from '@/domain/livestock/livestock';
import type { FactoryState } from '@/domain/production/production';
import { isBuilt } from '@/domain/town/construction';
import type { LayoutError } from '@/domain/world/layout';
import { validateMove } from '@/domain/world/placement';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';

/** A building with whatever it was doing. Out of the lists the clock works on, so its timers wait. */
export interface StoredBuilding {
  building: PlacedBuilding;
  storedAt: number;
  crop?: CropPlotState;
  herd?: LivestockState;
  factory?: FactoryState;
}

export type StoreResult = { ok: true; state: GameState } | { ok: false; state: GameState; error: LayoutError | 'UNDER_CONSTRUCTION' | 'STORE_FULL' };

/** Everything the player has, on the map or not: what counts toward limits and prices. */
export const ownedBuildings = (state: Pick<GameState, 'world' | 'stored'>): PlacedBuilding[] => [
  ...state.world.buildings,
  ...state.stored.map((s) => s.building),
];

export function storeBuilding(state: GameState, instanceId: string): StoreResult {
  const building = state.world.buildings.find((b) => b.instanceId === instanceId);
  if (!building) return { ok: false, state, error: 'BUILDING_NOT_FOUND' };
  if (!isBuilt(building, state.lastSimAt)) return { ok: false, state, error: 'UNDER_CONSTRUCTION' };
  if (state.stored.length >= ECONOMY.buildMode.storeSlots) return { ok: false, state, error: 'STORE_FULL' };
  const mine = (x: { buildingInstanceId: string }) => x.buildingInstanceId === instanceId;
  const entry: StoredBuilding = {
    building,
    storedAt: state.lastSimAt,
    crop: state.cropPlots.find(mine),
    herd: state.livestock.find(mine),
    factory: state.factories.find(mine),
  };
  return {
    ok: true,
    state: {
      ...state,
      world: { ...state.world, buildings: state.world.buildings.filter((b) => b !== building) },
      cropPlots: state.cropPlots.filter((x) => !mine(x)),
      livestock: state.livestock.filter((x) => !mine(x)),
      factories: state.factories.filter((x) => !mine(x)),
      stored: [...state.stored, entry],
    },
  };
}

export function placeStored(state: GameState, instanceId: string, originX: number, originY: number): StoreResult {
  const entry = state.stored.find((s) => s.building.instanceId === instanceId);
  const def = entry && STARTER_BUILDINGS[entry.building.definitionId];
  if (!entry || !def) return { ok: false, state, error: 'BUILDING_NOT_FOUND' };
  const check = validateMove(state.world, { ...def, footprint: entry.building.footprint }, instanceId, originX, originY);
  if (!check.valid) return { ok: false, state, error: check.error! };
  const waited = state.lastSimAt - entry.storedAt;
  const later = <T extends number | undefined>(at: T) => (at === undefined ? at : ((at + waited) as T));
  const { crop, herd, factory } = entry;
  return {
    ok: true,
    state: {
      ...state,
      world: { ...state.world, buildings: [...state.world.buildings, { ...entry.building, originX, originY }] },
      cropPlots: crop ? [...state.cropPlots, { ...crop, plantedAt: later(crop.plantedAt), readyAt: later(crop.readyAt) }] : state.cropPlots,
      livestock: herd
        ? [...state.livestock, { ...herd, animals: herd.animals.map((a) => ({ ...a, startedAt: later(a.startedAt), readyAt: later(a.readyAt) })) }]
        : state.livestock,
      factories: factory
        ? [...state.factories, { ...factory, jobs: factory.jobs.map((j) => ({ ...j, startedAt: j.startedAt + waited, readyAt: j.readyAt + waited })) }]
        : state.factories,
      stored: state.stored.filter((s) => s !== entry),
    },
  };
}
