/** Residents are the workforce: workshops and pens need hands to run (GDD v4 §4.2, §6.3). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { isBuilt } from '@/domain/town/construction';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';

const W = ECONOMY.workers;
const PENS = new Set<string>([...Object.values(ECONOMY.animals), ...Object.values(ECONOMY.park)].map((a) => a.building));

/** How many workers this building takes while it runs. */
export function crew(building: Pick<PlacedBuilding, 'definitionId' | 'level'>): number {
  // the same hands at every level: an upgrade makes a workshop faster, never hungrier for people
  if (building.definitionId in ECONOMY.workshops) return W.workshopCrew;
  return PENS.has(building.definitionId) ? W.penCrew : 0;
}

/** Workers are only counted once the town is big enough to be asked for them. */
export const workersMatter = (state: Pick<GameState, 'level'>): boolean => state.level >= W.level;

export const demand = (state: Pick<GameState, 'world' | 'paused' | 'lastSimAt'>): number =>
  state.world.buildings.filter((b) => isBuilt(b, state.lastSimAt) && !state.paused.includes(b.instanceId)).reduce((sum, b) => sum + crew(b), 0);

/** The buildings that have their hands: oldest first, until the workers run out. */
export function staffed(state: Pick<GameState, 'world' | 'paused' | 'lastSimAt' | 'population' | 'grantedWorkers' | 'level'>): Set<string> {
  const out = new Set<string>();
  let free = workersMatter(state) ? supply(state) : Number.POSITIVE_INFINITY;
  for (const b of state.world.buildings) {
    const hands = crew(b);
    if (!hands || !isBuilt(b, state.lastSimAt) || state.paused.includes(b.instanceId) || hands > free) continue;
    free -= hands;
    out.add(b.instanceId);
  }
  return out;
}

/** Stops a building, or starts it again. */
export function toggleRunning(state: GameState, instanceId: string): { ok: boolean; state: GameState; error?: 'BUILDING_NOT_FOUND' } {
  const building = state.world.buildings.find((b) => b.instanceId === instanceId);
  if (!building || !crew(building)) return { ok: false, state, error: 'BUILDING_NOT_FOUND' };
  const paused = state.paused.includes(instanceId) ? state.paused.filter((id) => id !== instanceId) : [...state.paused, instanceId];
  return { ok: true, state: { ...state, paused } };
}

export const supply = (state: Pick<GameState, 'population' | 'grantedWorkers'>): number =>
  Math.floor(state.population / W.residents) + state.grantedWorkers;
