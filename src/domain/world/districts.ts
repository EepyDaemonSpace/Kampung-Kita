/** Six districts, each a goal and a reward: the map's "levels" (GDD v4 §4.7). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { isWatered } from '@/domain/town/bonuses';
import { isBuilt } from '@/domain/town/construction';
import type { GameState } from '@/domain/world/starterWorld';

const built = (state: GameState, id: string) => state.world.buildings.filter((b) => b.definitionId === id && isBuilt(b, state.lastSimAt)).length;
/** Finished projects whose ids start with this: the stalls, the terraces. */
const finished = (state: GameState, prefix: string) => Object.entries(state.projects).filter(([id, p]) => p.done && id.startsWith(prefix)).length;
const projectsNamed = (prefix: string) => Object.keys(ECONOMY.projects).filter((id) => id.startsWith(prefix)).length;

export type DistrictId = keyof typeof ECONOMY.districts;

/** How far along each district's goal is: [done, needed]. */
const PROGRESS: Record<DistrictId, (state: GameState) => [number, number]> = {
  pusat: (s) => [['sawah', 'penggilingan', 'warung', 'rumah'].filter((id) => built(s, id) > 0).length, 4],
  // the water: fields a well reaches, where the first plan was a channel to dig
  sawah_utara: (s) => [Math.min(12, s.world.buildings.filter((f) => f.definitionId === 'sawah' && isBuilt(f, s.lastSimAt) && isWatered(s.world, f)).length), 12],
  tepi_sungai: (s) => [s.projects.jembatan?.done ? 1 : 0, 1],
  // three stalls, the jetty and three terraces are projects the village pays for together
  pasar_lama: (s) => [finished(s, 'lapak_'), projectsNamed('lapak_')],
  pelabuhan: (s) => [s.projects.dermaga?.done ? 1 : 0, 1],
  kaki_gunung: (s) => [finished(s, 'teras_'), projectsNamed('teras_')],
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

