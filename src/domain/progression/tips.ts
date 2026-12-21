import { ECONOMY } from '@/data/balance/economy';
import type { GameState } from '@/domain/world/starterWorld';

export type TipId = 'log' | 'field' | 'mill' | 'order' | 'house' | 'road';

/** Suggestions for a new town (GDD §13.10): done in any order, none of them required. */
export function tipsDone(state: GameState): Record<TipId, boolean> {
  const { world } = state;
  const has = (id: string) => world.buildings.some((b) => b.definitionId === id);
  const open = world.unlockedCells.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
  return {
    log: state.logging.length > 0 || open > ECONOMY.founding.camp ** 2,
    field: has('sawah') && state.cropPlots.some((p) => p.status !== 'EMPTY' || p.lastCrop !== undefined),
    mill: has('penggilingan'),
    order: state.ordersSent > 0,
    house: has('rumah'),
    road: world.terrain.some((row) => row.includes('road')),
  };
}
