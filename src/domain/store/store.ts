/** The Kepeng shop (GDD §17). Kepeng is earned by playing; nothing here is sold for money. Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { dayKey } from '@/domain/pasar/pasar';
import { hasRank } from '@/domain/town/rank';
import type { GameState } from '@/domain/world/starterWorld';

const S = ECONOMY.store;
export type ItemId = keyof typeof S.items;
export type Wearable = 'house' | 'train';
export type StoreError = 'ITEM_NOT_FOUND' | 'ALREADY_OWNED' | 'INSUFFICIENT_KEPENG' | 'JAMU_CAP' | 'JAMU_FULL';
type Result = { ok: boolean; state: GameState; error?: StoreError };

const item = (id: string) => (S.items as Record<string, { kind: string; price: number }>)[id];
const fail = (state: GameState, error: StoreError): Result => ({ ok: false, state, error });

/** Takes the price, or says the purse is too light. */
const pay = (state: GameState, price: number, patch: Partial<GameState>): Result =>
  state.kepeng < price ? fail(state, 'INSUFFICIENT_KEPENG') : { ok: true, state: { ...state, ...patch, kepeng: state.kepeng - price } };

/** A look or a decoration, bought once. A new look is put on straight away. */
export function buyItem(state: GameState, id: string): Result {
  const found = item(id);
  if (!found) return fail(state, 'ITEM_NOT_FOUND');
  if (state.owned.includes(id)) return fail(state, 'ALREADY_OWNED');
  const worn = found.kind === 'deco' ? state.worn : { ...state.worn, [found.kind]: id };
  return pay(state, found.price, { owned: [...state.owned, id], worn });
}

/** Owned, or a train colour a Kota Kecil has earned by rank (town building §3.4). */
export const canWear = (state: GameState, id: string): boolean =>
  state.owned.includes(id) || (item(id)?.kind === 'train' && hasRank(state.population, 'kota_kecil'));

export function wear(state: GameState, kind: Wearable, id: string | null): Result {
  if (id !== null && (!canWear(state, id) || item(id)?.kind !== kind)) return fail(state, 'ITEM_NOT_FOUND');
  return { ok: true, state: { ...state, worn: { ...state.worn, [kind]: id ?? undefined } } };
}

/** How many jamu have been bought today. */
export const jamuBoughtToday = (state: GameState): number =>
  state.jamuBought.day === dayKey(state.lastSimAt) ? state.jamuBought.count : 0;

export function buyJamu(state: GameState): Result {
  const count = jamuBoughtToday(state);
  if (count >= S.jamu.perDay) return fail(state, 'JAMU_CAP');
  if (state.jamu >= ECONOMY.tugas.maxJamu) return fail(state, 'JAMU_FULL');
  return pay(state, S.jamu.price, { jamu: state.jamu + 1, jamuBought: { day: dayKey(state.lastSimAt), count: count + 1 } });
}

/** One more woodcutter; a Rumah Penebang earns the same by playing. */
export const buyCrew = (state: GameState): Result =>
  state.extraCrew ? fail(state, 'ALREADY_OWNED') : pay(state, S.crew.price, { extraCrew: true });
