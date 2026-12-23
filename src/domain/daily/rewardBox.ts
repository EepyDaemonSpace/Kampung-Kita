/** Gifts that do not fit wait here and are never dropped (GDD v4 §12). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import type { GameState } from '@/domain/world/starterWorld';

const CAP = ECONOMY.tugas.maxJamu;

/** Adds jamu up to the cap; what does not fit goes to the reward box. */
export function addJamu(state: GameState, count: number): GameState {
  if (count <= 0) return state;
  const room = Math.max(0, CAP - state.jamu);
  const taken = Math.min(room, count);
  return { ...state, jamu: state.jamu + taken, rewardBox: { jamu: state.rewardBox.jamu + (count - taken) } };
}

/** Gives the boxed jamu back as room appears. */
export function settleRewardBox(state: GameState): GameState {
  if (state.rewardBox.jamu <= 0 || state.jamu >= CAP) return state;
  const taken = Math.min(CAP - state.jamu, state.rewardBox.jamu);
  return { ...state, jamu: state.jamu + taken, rewardBox: { jamu: state.rewardBox.jamu - taken } };
}
