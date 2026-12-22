import { ECONOMY, priceOf } from '@/data/balance/economy';
import { takeGoods, type InventoryState } from '@/domain/inventory/inventory';
import { makeableGoods, random } from '@/domain/orders/orders';
import { hasProject } from '@/domain/projects/projects';
import type { GameState } from '@/domain/world/starterWorld';

export interface Wagon {
  itemId: string;
  quantity: number;
  loaded: boolean;
  /** Starred units in the load; they pay more. */
  special?: number;
}

export interface TrainState {
  /** Trip counter; with the save's seed it fixes requests and cargo home. */
  seq: number;
  wagons: Wagon[];
  /** Set when the train leaves full; it can be unloaded from that time. */
  returnsAt: number | null;
  swapped: boolean;
  /** When this trip's requests came in; leaving within the early window pays more. Absent in old saves: no window. */
  openedAt?: number;
  /** Set when it left inside the early window. */
  early?: boolean;
}

/** True when a trip that opened at `openedAt` leaves at `nowMs` inside its early window. */
export const leavesEarly = (openedAt: number | undefined | null, nowMs: number, minutes: number): boolean =>
  openedAt !== undefined && openedAt !== null && nowMs - openedAt <= minutes * 60_000;

/** Milliseconds left of the early window, 0 once it has closed or when the trip has none. */
export const earlyLeft = (openedAt: number | undefined | null, nowMs: number, minutes: number): number =>
  openedAt === undefined || openedAt === null ? 0 : Math.max(0, openedAt + minutes * 60_000 - nowMs);

export type TrainError =
  | 'NO_TRAIN'
  | 'TRAIN_AWAY'
  | 'NOT_DEPARTED'
  | 'WAGON_LOADED'
  | 'ALREADY_SWAPPED'
  | 'INSUFFICIENT_INPUTS';

const MATERIALS = [...ECONOMY.barn.materials, ...ECONOMY.expansion.materials];

function request(seed: number, goods: string[], level: number): Wagon {
  const next = random(seed);
  const itemId = goods[Math.floor(next() * goods.length)];
  const quantity = ECONOMY.kereta.baseQty + Math.floor(next() * (2 + Math.floor(level / 5)));
  return { itemId, quantity, loaded: false };
}

export function createTrain(seed: number, seq: number, goods: string[], level: number, size: number = ECONOMY.kereta.wagons, openedAt?: number): TrainState {
  const wagons = Array.from({ length: size }, (_, i) =>
    request(seed + seq * 977 + i * 131, goods, level),
  );
  return { seq, wagons, returnsAt: null, swapped: false, ...(openedAt === undefined ? {} : { openedAt }) };
}

/** Brings the train and the truck in at their levels and replaces requests the town can no longer make. */
export function refreshTrain(state: GameState): GameState {
  let next = state;
  if (state.level >= ECONOMY.features.kereta.level) next = refreshConvoy(next, 'train', 0, ECONOMY.kereta.wagons);
  if (state.level >= ECONOMY.features.truk.level) next = refreshConvoy(next, 'truck', TRUCK_SEED, truckCrates(next));
  return next;
}

/** The truck's crates: the Stasiun Besar adds a second route, so two more (GDD v4 §4.3). */
export const truckCrates = (state: GameState): number => ECONOMY.truk.crates + (hasProject(state, 'stasiun') ? ECONOMY.eras.stasiunCrates : 0);

/** Keeps the truck's requests from mirroring the train's. */
export const TRUCK_SEED = 50_021;

function refreshConvoy(state: GameState, key: 'train' | 'truck', salt: number, size: number): GameState {
  const goods = makeableGoods(state);
  if (goods.length === 0) return state;
  const convoy = state[key];
  const seed = state.orderSeed + salt;
  if (!convoy) return { ...state, [key]: createTrain(seed, 1, goods, state.level, size, state.lastSimAt) };

  const stale = (w: Wagon) => !w.loaded && !goods.includes(w.itemId);
  if (convoy.returnsAt !== null || !convoy.wagons.some(stale)) return state;
  const wagons = convoy.wagons.map((w, i) => (stale(w) ? request(seed + convoy.seq * 977 + i * 131 + 1, goods, state.level) : w));
  return { ...state, [key]: { ...convoy, wagons } };
}

/** Loads one wagon; the train leaves as soon as the last one is full. */
export function loadWagon(
  train: TrainState,
  index: number,
  inventory: InventoryState,
  nowMs: number,
  tripMinutes: number = ECONOMY.kereta.tripMinutes,
  earlyMinutes: number = ECONOMY.early.trainMinutes,
): { ok: boolean; train: TrainState; inventory: InventoryState; error?: TrainError } {
  const fail = (error: TrainError) => ({ ok: false, train, inventory, error });
  if (train.returnsAt !== null) return fail('TRAIN_AWAY');
  const wagon = train.wagons[index];
  if (!wagon || wagon.loaded) return fail('WAGON_LOADED');
  const removed = takeGoods(inventory, wagon.itemId, wagon.quantity);
  if (!removed) return fail('INSUFFICIENT_INPUTS');

  const wagons = train.wagons.map((w, i) => (i === index ? { ...w, loaded: true, special: removed.specialUsed } : w));
  const returnsAt = wagons.every((w) => w.loaded)
    ? nowMs + tripMinutes * 60_000
    : null;
  const early = returnsAt !== null && leavesEarly(train.openedAt, nowMs, earlyMinutes);
  return { ok: true, train: { ...train, wagons, returnsAt, ...(early ? { early } : {}) }, inventory: removed.inventory };
}

export function swapWagon(
  train: TrainState,
  index: number,
  seed: number,
  goods: string[],
  level: number,
): { ok: boolean; train: TrainState; error?: TrainError } {
  const fail = (error: TrainError) => ({ ok: false, train, error });
  if (train.returnsAt !== null) return fail('TRAIN_AWAY');
  if (train.swapped) return fail('ALREADY_SWAPPED');
  const wagon = train.wagons[index];
  if (!wagon || wagon.loaded) return fail('WAGON_LOADED');
  const others = goods.filter((g) => g !== wagon.itemId);
  const next = request(seed + train.seq * 977 + index * 131 + 2, others.length ? others : goods, level);
  const wagons = train.wagons.map((w, i) => (i === index ? next : w));
  return { ok: true, train: { ...train, wagons, swapped: true } };
}

/** What the returned train brings: koin for the cargo and one material per wagon. */
export function unloadTrain(
  train: TrainState,
  seed: number,
  nowMs: number,
  worth: (wagon: Wagon) => number = (w) => priceOf(w.itemId) * w.quantity,
  multiplier: number = ECONOMY.kereta.coinMultiplier,
  perWagon: number = ECONOMY.kereta.materialsPerWagon,
): { ok: boolean; koin: number; materials: Record<string, number>; error?: TrainError } {
  const fail = (error: TrainError) => ({ ok: false, koin: 0, materials: {}, error });
  if (train.returnsAt === null) return fail('NOT_DEPARTED');
  if (nowMs < train.returnsAt) return fail('TRAIN_AWAY');

  const value = train.wagons.reduce((sum, w) => sum + worth(w), 0);
  const next = random(seed + train.seq * 7919);
  const materials: Record<string, number> = {};
  for (let i = 0; i < train.wagons.length * perWagon; i++) {
    const id = MATERIALS[Math.floor(next() * MATERIALS.length)];
    materials[id] = (materials[id] ?? 0) + 1;
  }
  return { ok: true, koin: Math.round(value * multiplier * (train.early ? 1 + ECONOMY.early.bonus : 1)), materials };
}
