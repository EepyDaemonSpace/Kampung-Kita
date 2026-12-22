/** The market truck (GDD v3 §18.1): the train's crates, but it may leave before they are all full. */
import { ECONOMY } from '@/data/balance/economy';
import { createTrain, leavesEarly, loadWagon, swapWagon, truckCrates, TRUCK_SEED, unloadTrain, type TrainError, type Wagon } from '@/domain/kereta/kereta';
import { marketValue } from '@/domain/season/fieldRules';
import { recordSale } from '@/domain/market/prices';
import { makeableGoods } from '@/domain/orders/orders';
import type { GameState } from '@/domain/world/starterWorld';

const T = ECONOMY.truk;
export type TruckError = TrainError | 'TOO_FEW_CRATES';
type Result = { ok: boolean; state: GameState; error?: TruckError };
const fail = (state: GameState, error: TruckError): Result => ({ ok: false, state, error });

export function loadTruck(state: GameState, index: number): Result {
  if (!state.truck) return fail(state, 'NO_TRAIN');
  const res = loadWagon(state.truck, index, state.inventory, state.lastSimAt, T.tripMinutes, ECONOMY.early.truckMinutes);
  if (!res.ok) return fail(state, res.error!);
  return { ok: true, state: { ...state, truck: res.train, inventory: res.inventory } };
}

/** Sends the truck off with what it has, once it has enough. */
export function sendTruck(state: GameState, nowMs: number): Result {
  const { truck } = state;
  if (!truck) return fail(state, 'NO_TRAIN');
  if (truck.returnsAt !== null) return fail(state, 'TRAIN_AWAY');
  if (truck.wagons.filter((w) => w.loaded).length < T.minToLeave) return fail(state, 'TOO_FEW_CRATES');
  const early = leavesEarly(truck.openedAt, nowMs, ECONOMY.early.truckMinutes);
  return { ok: true, state: { ...state, truck: { ...truck, returnsAt: nowMs + T.tripMinutes * 60_000, ...(early ? { early } : {}) } } };
}

export function swapTruck(state: GameState, index: number): Result {
  if (!state.truck) return fail(state, 'NO_TRAIN');
  const res = swapWagon(state.truck, index, state.orderSeed + TRUCK_SEED, makeableGoods(state), state.level);
  return res.ok ? { ok: true, state: { ...state, truck: res.train } } : fail(state, res.error!);
}

/** Pays for what went to the city, a little more if every crate was full. */
export function unloadTruck(state: GameState): Result {
  const { truck } = state;
  if (!truck) return fail(state, 'NO_TRAIN');
  const cargo = truck.wagons.filter((w) => w.loaded);
  const full = cargo.length === truck.wagons.length;
  let after = state;
  const worth = (w: Wagon) => {
    // two crates of one good: the second sells into the drop the first made
    const value = marketValue(after, w.itemId, w.quantity, w.special ?? 0);
    after = recordSale(after, w.itemId, w.quantity);
    return value;
  };
  const seed = state.orderSeed + TRUCK_SEED;
  const multiplier = T.coinMultiplier * (full ? 1 + T.fullBonus : 1);
  const res = unloadTrain({ ...truck, wagons: cargo }, seed, state.lastSimAt, worth, multiplier, T.materialsPerCrate);
  if (!res.ok) return fail(state, res.error!);

  const materials = { ...state.materials };
  for (const [id, qty] of Object.entries(res.materials)) materials[id] = (materials[id] ?? 0) + qty;
  return {
    ok: true,
    state: {
      ...state,
      currency: state.currency + res.koin,
      materials,
      prices: after.prices,
      truck: createTrain(seed, truck.seq + 1, makeableGoods(state), state.level, truckCrates(state), state.lastSimAt),
    },
  };
}
