/** Time-limited boosts and koin pouches bought with Kepeng, each capped by day (GDD v4 §10.2). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { dayKey } from '@/domain/pasar/pasar';
import type { GameState } from '@/domain/world/starterWorld';

const B = ECONOMY.boosters;
export type BoosterId = keyof typeof B;

export interface Boosts {
  /** When each running boost ends. */
  until: Partial<Record<BoosterId, number>>;
  day: number;
  bought: Partial<Record<BoosterId, number>>;
}

export const boughtToday = (state: GameState, id: BoosterId): number => (state.boosts.day === dayKey(state.lastSimAt) ? (state.boosts.bought[id] ?? 0) : 0);

export const boostOn = (state: GameState, id: BoosterId): boolean => (state.boosts.until[id] ?? 0) > state.lastSimAt;

/** The koin in a pouch grows with the town, so it stays worth about the same play. */
export const pouchKoin = (id: BoosterId, level: number): number => ('koinPerLevel' in B[id] ? (B[id] as { koinPerLevel: number }).koinPerLevel * level : 0);

export function buyBoost(state: GameState, id: BoosterId): { ok: boolean; state: GameState; error?: 'ITEM_NOT_FOUND' | 'INSUFFICIENT_KEPENG' | 'DAILY_CAP' } {
  const item = B[id] as { price: number; perDay: number; minutes?: number };
  if (!item) return { ok: false, state, error: 'ITEM_NOT_FOUND' };
  const count = boughtToday(state, id);
  if (count >= item.perDay) return { ok: false, state, error: 'DAILY_CAP' };
  if (state.kepeng < item.price) return { ok: false, state, error: 'INSUFFICIENT_KEPENG' };
  const day = dayKey(state.lastSimAt);
  const bought = { ...(state.boosts.day === day ? state.boosts.bought : {}), [id]: count + 1 };
  // buying again while one runs adds its time on the end
  const until = item.minutes ? { ...state.boosts.until, [id]: Math.max(state.lastSimAt, state.boosts.until[id] ?? 0) + item.minutes * 60_000 } : state.boosts.until;
  return { ok: true, state: { ...state, kepeng: state.kepeng - item.price, currency: state.currency + pouchKoin(id, state.level), boosts: { day, bought, until } } };
}

/** Crop, workshop and XP speeds while their boosts run. */
export const cropTimeFactor = (state: GameState): number => (boostOn(state, 'pupuk') ? 0.5 : 1);
export const workTimeFactor = (state: GameState): number => (boostOn(state, 'mesin') ? 0.7 : 1);
export const xpFactor = (state: GameState): number => (boostOn(state, 'berkah') ? B.berkah.factor : 1);

type Result = { ok: boolean; state: GameState; error?: 'ALREADY_OWNED' | 'INSUFFICIENT_KEPENG' };
const C = ECONOMY.conveniences;

/** One more builder, for good. */
export function buyBuilder(state: GameState): Result {
  if (state.boughtBuilder) return { ok: false, state, error: 'ALREADY_OWNED' };
  if (state.kepeng < C.builderPrice) return { ok: false, state, error: 'INSUFFICIENT_KEPENG' };
  return { ok: true, state: { ...state, kepeng: state.kepeng - C.builderPrice, boughtBuilder: true } };
}

/** A bigger lumbung, a few times at most. */
export function buyStorage(state: GameState): Result {
  if (state.storageBought >= C.storageMax) return { ok: false, state, error: 'ALREADY_OWNED' };
  if (state.kepeng < C.storagePrice) return { ok: false, state, error: 'INSUFFICIENT_KEPENG' };
  return {
    ok: true,
    state: { ...state, kepeng: state.kepeng - C.storagePrice, storageBought: state.storageBought + 1, inventory: { ...state.inventory, capacity: state.inventory.capacity + C.storageStep } },
  };
}

/** One more queue slot for a chosen workshop, over what koin can buy. */
export function buyKepengSlot(state: GameState, buildingInstanceId: string): { ok: boolean; state: GameState; error?: 'BUILDING_NOT_FOUND' | 'MAX_SLOTS' | 'INSUFFICIENT_KEPENG' } {
  const factory = state.factories.find((f) => f.buildingInstanceId === buildingInstanceId);
  if (!factory) return { ok: false, state, error: 'BUILDING_NOT_FOUND' };
  if (state.slotsBought >= C.slotMax) return { ok: false, state, error: 'MAX_SLOTS' };
  if (state.kepeng < C.slotPrice) return { ok: false, state, error: 'INSUFFICIENT_KEPENG' };
  const factories = state.factories.map((f) => (f === factory ? { ...f, slots: f.slots + 1 } : f));
  return { ok: true, state: { ...state, factories, kepeng: state.kepeng - C.slotPrice, slotsBought: state.slotsBought + 1 } };
}
