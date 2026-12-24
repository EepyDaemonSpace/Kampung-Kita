import { isRoad } from '@/domain/world/surfaces';
import { ECONOMY } from '@/data/balance/economy';
import type { GameState } from '@/domain/world/starterWorld';

export type TipId = 'log' | 'field' | 'mill' | 'order' | 'house' | 'road';

/** Suggestions for a new town (GDD §13.10): done in any order, none of them required. */
export function tipsDone(state: GameState): Record<TipId, boolean> {
  const { world } = state;
  const has = (id: string) => world.buildings.some((b) => b.definitionId === id);
  const open = world.unlockedCells.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
  return {
    // the order of the keys is the order they are shown: what builds in seconds fills the wait while the
    // first crop grows, so the first order comes when there is something to send
    log: state.logging.length > 0 || open > ECONOMY.founding.camp ** 2,
    field: has('sawah') && state.cropPlots.some((p) => p.status !== 'EMPTY' || p.lastCrop !== undefined),
    house: has('rumah'),
    road: world.terrain.some((row) => row.some(isRoad)),
    mill: has('penggilingan'),
    order: state.ordersSent > 0,
  };
}

/** The build-menu tab that holds what the next tip asks for, so the menu opens on it (GDD v4 §11). */
export function tipTab(state: GameState): 'town' | 'farm' | 'kitchen' | null {
  const next = (Object.entries(tipsDone(state)).find(([, done]) => !done)?.[0] ?? null) as TipId | null;
  return next === 'house' ? 'town' : next === 'field' || next === 'road' ? 'farm' : next === 'mill' ? 'kitchen' : null;
}
