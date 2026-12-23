/**
 * New residents move in while the town is happy, up to the room it has, and never leave (GDD v4 §4.2, §6.2).
 * The clock runs only while the town is happy; a long absence counts as one night. Pure.
 */
import { ECONOMY } from '@/data/balance/economy';
import { happiness, mood } from '@/domain/town/happiness';
import { populationCap } from '@/domain/town/town';
import type { GameState } from '@/domain/world/starterWorld';

const N = ECONOMY.needs;
const HOUR = 3_600_000;

export function settleMoveIn(state: GameState): GameState {
  // before the town asks for anything there is nothing to be pleased about
  if (state.level < N.foodLevel) return state;
  const now = state.lastSimAt;
  const room = populationCap(state.world.buildings) - state.population;
  // sad, or full: the clock does not run, so happiness has to be earned first
  if (mood(happiness(state)) !== 'happy' || room <= 0) return state.moveInAt === now ? state : { ...state, moveInAt: now };
  if (!state.moveInAt) return { ...state, moveInAt: now };
  const hours = Math.min(N.awayCapHours, Math.max(0, now - state.moveInAt) / HOUR);
  const gained = Math.min(room, Math.floor(hours * N.moveInPerHour));
  if (gained < 1) return state;
  // a whole night away uses up the whole wait; otherwise the part hour that was left over carries on
  const capped = (now - state.moveInAt) / HOUR >= N.awayCapHours;
  return { ...state, population: state.population + gained, moveInAt: capped ? now : state.moveInAt + (gained / N.moveInPerHour) * HOUR };
}
