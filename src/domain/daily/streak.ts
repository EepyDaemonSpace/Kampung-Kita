/** Semangat: a flame for every day all missions are done, one lost per day missed (GDD v4 §4.5). Pure. */
import { wallClock, zoneAt } from '@/shared/calendar';
import { ECONOMY } from '@/data/balance/economy';
import type { GameState } from '@/domain/world/starterWorld';

const S = ECONOMY.streak;

export interface Streak {
  flames: number;
  /** Local midnight of the last full day. */
  lastFull: number;
}

const midnight = (ms: number) => wallClock(ms).setUTCHours(0, 0, 0, 0) - zoneAt(ms) * 60_000;
/** Whole calendar days from one midnight to another; rounding absorbs a clock change. */
const daysBetween = (from: number, to: number) => Math.round((to - from) / 86_400_000);

/** How many flames burn on a given day, after any missed ones have cost theirs. */
export function flamesOn(state: GameState, nowMs: number): number {
  if (!state.streak.flames) return 0;
  const missed = Math.max(0, daysBetween(state.streak.lastFull, midnight(nowMs)) - 1);
  return Math.max(0, state.streak.flames - missed);
}

/** Today's missions are all done. */
export function streakFullDay(state: GameState): GameState {
  const today = midnight(state.lastSimAt);
  if (state.streak.flames && today <= state.streak.lastFull) return state;
  return { ...state, streak: { flames: Math.min(S.max, flamesOn(state, state.lastSimAt) + 1), lastFull: today } };
}

/** The share added to order koin. */
export const streakBonus = (state: GameState): number => flamesOn(state, state.lastSimAt) * S.bonusPerFlame;
