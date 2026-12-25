/** Taking a building down for good: what it pays back and when it is refused (GDD v4 §4.11). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { isBuilt } from '@/domain/town/construction';
import { residentsOf } from '@/domain/town/needs';
import { populationCap } from '@/domain/town/town';
import type { GameState } from '@/domain/world/starterWorld';
import { ownedBuildings } from '@/domain/world/store';

export type SellError = 'BUILDING_NOT_FOUND' | 'UNDER_CONSTRUCTION' | 'BUILDING_BUSY' | 'FACTORY_NOT_IDLE' | 'ANIMALS_BUSY' | 'PEOPLE_NEEDED';

export type SellResult =
  | { ok: true; state: GameState; refund: number; returned: Record<string, number> }
  | { ok: false; state: GameState; error: SellError };

/** The sheet's Remove: a site can be cancelled with everything back, and a growing crop is given up. */
export function removeBuilding(state: GameState, instanceId: string, rate = ECONOMY.buildMode.sellBack): SellResult {
  const bldg = state.world.buildings.find((b) => b.instanceId === instanceId);
  if (!bldg) return { ok: false, state, error: 'BUILDING_NOT_FOUND' };
  const mine = (x: { buildingInstanceId: string }) => x.buildingInstanceId === instanceId;
  if (state.factories.find(mine)?.jobs.length) return { ok: false, state, error: 'FACTORY_NOT_IDLE' };
  if (state.livestock.find(mine)?.animals.some((a) => a.status !== 'IDLE')) return { ok: false, state, error: 'ANIMALS_BUSY' };

  const def = STARTER_BUILDINGS[bldg.definitionId];
  const populationLoss = def?.category === 'residential' ? residentsOf(bldg) : 0;
  const population = state.population - populationLoss;
  // A house cannot go while a workshop or field still depends on its people.
  const others = state.world.buildings.filter((b) => b !== bldg);
  const overfull = populationCap(others) < populationCap(state.world.buildings) && population > populationCap(others);
  const stranded = overfull || (populationLoss > 0 && others.some((b) => (STARTER_BUILDINGS[b.definitionId]?.requiresPopulation ?? 0) > population));
  if (stranded) return { ok: false, state, error: 'PEOPLE_NEEDED' };

  // a free field pays nothing back, or placing and removing it would mint koin
  const free = bldg.definitionId === 'sawah' && ownedBuildings(state).filter((b) => b.definitionId === 'sawah').length <= ECONOMY.founding.freeSawah;
  // a new site still carries what was paid for it, whatever level was traded into it; an upgrade clears that
  const unbuilt = !isBuilt(bldg, state.lastSimAt) && (bldg.level === 1 || bldg.spent !== undefined);
  const refund = unbuilt ? (bldg.spent?.koin ?? 0) : def && !free ? Math.floor(def.cost * rate) : 0;
  const returned = unbuilt ? (bldg.spent?.materials ?? {}) : {};

  return {
    ok: true,
    refund,
    returned,
    state: {
      ...state,
      currency: state.currency + refund,
      materials: Object.entries(returned).reduce((m, [id, amount]) => ({ ...m, [id]: (m[id] ?? 0) + amount }), state.materials),
      population,
      // the neighbour who helped here is free to help elsewhere
      helped: state.helped.filter((id) => id !== instanceId),
      cropPlots: state.cropPlots.filter((x) => !mine(x)),
      livestock: state.livestock.filter((x) => !mine(x)),
      factories: state.factories.filter((x) => !mine(x)),
      world: { ...state.world, buildings: others },
    },
  };
}

/** Why build mode will not sell or replace this: it has to be finished and doing nothing. */
export function busyReason(state: GameState, instanceId: string): SellError | null {
  const bldg = state.world.buildings.find((b) => b.instanceId === instanceId);
  if (!bldg) return 'BUILDING_NOT_FOUND';
  if (!isBuilt(bldg, state.lastSimAt)) return 'UNDER_CONSTRUCTION';
  const mine = (x: { buildingInstanceId: string }) => x.buildingInstanceId === instanceId;
  if (state.factories.find(mine)?.jobs.length) return 'FACTORY_NOT_IDLE';
  if (state.livestock.find(mine)?.animals.some((a) => a.status !== 'IDLE')) return 'ANIMALS_BUSY';
  return state.cropPlots.some((p) => mine(p) && p.status !== 'EMPTY') ? 'BUILDING_BUSY' : null;
}

export function sellBuilding(state: GameState, instanceId: string, rate?: number): SellResult {
  const error = busyReason(state, instanceId);
  return error ? { ok: false, state, error } : removeBuilding(state, instanceId, rate);
}
