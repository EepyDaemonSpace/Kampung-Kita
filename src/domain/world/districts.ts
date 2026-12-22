/** Six districts, each a goal and a reward: the map's "levels" (GDD v4 §4.7). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { isBuilt } from '@/domain/town/construction';
import type { GameState } from '@/domain/world/starterWorld';

const built = (state: GameState, id: string) => state.world.buildings.filter((b) => b.definitionId === id && isBuilt(b, state.lastSimAt)).length;
const openTiles = (state: GameState) => state.world.unlockedCells.reduce((sum, row) => sum + row.filter(Boolean).length, 0);

export type DistrictId = keyof typeof ECONOMY.districts;

/** How far along each district's goal is: [done, needed]. */
const PROGRESS: Record<DistrictId, (state: GameState) => [number, number]> = {
  pusat: (s) => [['sawah', 'penggilingan', 'warung', 'rumah'].filter((id) => built(s, id) > 0).length, 4],
  sawah_utara: (s) => [Math.min(12, built(s, 'sawah')), 12],
  tepi_sungai: (s) => [s.projects.jembatan?.done ? 1 : 0, 1],
  pasar_lama: (s) => [Math.min(200, s.ordersSent), 200],
  pelabuhan: (s) => [Math.min(1200, openTiles(s)), 1200],
  // the listed projects only: the endless fund has its own reward
  kaki_gunung: (s) => [Object.entries(s.projects).filter(([id, p]) => p.done && id in ECONOMY.projects).length, 6],
};

export interface District {
  id: DistrictId;
  level: number;
  done: number;
  needed: number;
  claimed: boolean;
}

export const districts = (state: GameState): District[] =>
  (Object.keys(ECONOMY.districts) as DistrictId[]).map((id) => {
    const [done, needed] = PROGRESS[id](state);
    return { id, level: ECONOMY.districts[id].level, done, needed, claimed: state.districtsDone.includes(id) };
  });

export function claimDistrict(state: GameState, id: DistrictId): { ok: boolean; state: GameState; error?: 'NOT_READY' } {
  const found = districts(state).find((d) => d.id === id);
  if (!found || found.claimed || state.level < found.level || found.done < found.needed) return { ok: false, state, error: 'NOT_READY' };
  const reward = ECONOMY.districts[id];
  return {
    ok: true,
    state: { ...state, currency: state.currency + reward.koin, kepeng: state.kepeng + reward.kepeng, districtsDone: [...state.districtsDone, id] },
  };
}

/** District rewards that can be taken now. */
export const claimableDistricts = (state: GameState): number => districts(state).filter((d) => !d.claimed && state.level >= d.level && d.done >= d.needed).length;

