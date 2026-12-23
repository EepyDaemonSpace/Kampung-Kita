/** One boat that fetches goods only other islands have (GDD v3 §18.2). Pure. */
import { pinisiExtra } from '@/domain/world/perks';
import { ECONOMY } from '@/data/balance/economy';
import { addItems, removeItems } from '@/domain/inventory/inventory';
import { leavesEarly } from '@/domain/kereta/kereta';
import { random } from '@/domain/orders/orders';
import type { GameState } from '@/domain/world/starterWorld';

export type IslandId = keyof typeof ECONOMY.islands;
export interface Voyage {
  island: IslandId;
  returnsAt: number;
  /** Sailed within the window after the boat came home. */
  early?: boolean;
}

export type VoyageError = 'ISLAND_NOT_FOUND' | 'LOCKED' | 'BOAT_AWAY' | 'NO_BOAT' | 'INSUFFICIENT_INPUTS' | 'CAPACITY_EXCEEDED';
type Result = { ok: boolean; state: GameState; error?: VoyageError };
const fail = (state: GameState, error: VoyageError): Result => ({ ok: false, state, error });

/** Loads an island's provisions in one go and sets sail. */
export function sail(state: GameState, island: IslandId, nowMs: number): Result {
  const isle = ECONOMY.islands[island];
  if (!isle) return fail(state, 'ISLAND_NOT_FOUND');
  if (state.level < isle.level) return fail(state, 'LOCKED');
  if (state.voyage) return fail(state, 'BOAT_AWAY');
  let inventory = state.inventory;
  for (const [id, qty] of Object.entries(isle.needs as Record<string, number>)) {
    const taken = removeItems(inventory, id, qty);
    if (!taken.ok) return fail(state, 'INSUFFICIENT_INPUTS');
    inventory = taken.inventory;
  }
  const early = leavesEarly(state.boatFreeAt, nowMs, ECONOMY.early.boatMinutes);
  return { ok: true, state: { ...state, inventory, voyage: { island, returnsAt: nowMs + isle.hours * 3_600_000, ...(early ? { early } : {}) } } };
}

/** Takes the cargo off the returned boat, all of it or none. */
export function unloadBoat(state: GameState): Result {
  const { voyage } = state;
  if (!voyage) return fail(state, 'NO_BOAT');
  if (voyage.returnsAt > state.lastSimAt) return fail(state, 'BOAT_AWAY');
  const isle = ECONOMY.islands[voyage.island];
  // sailing soon after the boat came home brings a tenth more of the island's good, at least one
  const bonus = voyage.early ? Math.max(1, Math.round(isle.qty * ECONOMY.early.bonus)) : 0;
  const added = addItems(state.inventory, isle.gives, isle.qty + pinisiExtra(state) + bonus);
  if (!added.ok) return fail(state, 'CAPACITY_EXCEEDED');

  const kinds = [...ECONOMY.barn.materials, ...ECONOMY.expansion.materials];
  const next = random(state.orderSeed + Math.floor(voyage.returnsAt / 1000));
  const materials = { ...state.materials };
  for (let i = 0; i < isle.materials; i++) {
    const id = kinds[Math.floor(next() * kinds.length)];
    materials[id] = (materials[id] ?? 0) + 1;
  }
  return { ok: true, state: { ...state, inventory: added.inventory, materials, voyage: null, boatFreeAt: state.lastSimAt } };
}
