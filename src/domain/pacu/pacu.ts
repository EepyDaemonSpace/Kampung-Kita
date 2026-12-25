/** A weekly boat race against three rival villages (GDD v3 §19.3). Pure and deterministic. */
import { zoneAt } from '@/shared/calendar';
import { ECONOMY, priceOf } from '@/data/balance/economy';
import { baseId, removeItems } from '@/domain/inventory/inventory';
import { random } from '@/domain/orders/orders';
import type { GameState } from '@/domain/world/starterWorld';

const P = ECONOMY.pacu;
const DAY = 86_400_000;

export interface Race {
  week: number;
  strokes: number;
  last?: { place: number; koin: number };
}

export type RaceError = 'LOCKED' | 'INSUFFICIENT_INPUTS';

/** Weeks start on Monday by the device's clock; 1 January 1970 was a Thursday. */
export const weekOf = (nowMs: number): number => Math.floor((nowMs + zoneAt(nowMs) * 60_000 - 4 * DAY) / (7 * DAY));

/** The rival villages' strokes this week, fixed by the save and the week. */
export function rivals(seed: number, week: number): number[] {
  const next = random(seed + week * 13);
  return P.rivals.map((base) => Math.round(base * (1 - P.spread + 2 * P.spread * next())));
}

/** Feeds the paddlers: each koin of food is one stroke. */
export function paddle(state: GameState, itemId: string, quantity: number): { ok: boolean; state: GameState; error?: RaceError } {
  if (state.level < ECONOMY.features.pacu_jalur.level) return { ok: false, state, error: 'LOCKED' };
  const taken = removeItems(state.inventory, itemId, quantity);
  if (!taken.ok) return { ok: false, state, error: 'INSUFFICIENT_INPUTS' };
  const week = weekOf(state.lastSimAt);
  const race = state.race ?? { week, strokes: 0 };
  return {
    ok: true,
    state: { ...state, inventory: taken.inventory, race: { ...race, week, strokes: race.strokes + priceOf(baseId(itemId)) * quantity } },
  };
}

/** Ranks and pays a finished week, once. A clock set back changes nothing. */
export function refreshRace(state: GameState): GameState {
  const { race } = state;
  const week = weekOf(state.lastSimAt);
  if (!race || week <= race.week) return state;
  if (race.strokes === 0) return { ...state, race: { ...race, week } };
  const place = 1 + rivals(state.orderSeed, race.week).filter((strokes) => strokes > race.strokes).length;
  const koin = P.prizes[place - 1];
  return {
    ...state,
    currency: state.currency + koin,
    kepeng: state.kepeng + (place === 1 ? P.firstKepeng : 0),
    race: { week, strokes: 0, last: { place, koin } },
  };
}
