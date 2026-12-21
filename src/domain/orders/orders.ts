import { ECONOMY, priceOf } from '@/data/balance/economy';
import { removeItems, type InventoryState } from '@/domain/inventory/inventory';
import type { GameState } from '@/domain/world/starterWorld';

export interface OrderLine {
  itemId: string;
  quantity: number;
}

export interface TownOrder {
  id: string;
  resident: string;
  lines: OrderLine[];
  rewardCurrency: number;
  rewardXp: number;
  /** A skipped slot's replacement can only be filled from this time. */
  availableAt: number;
}

export const RESIDENTS = ['Bu Sari', 'Mas Budi', 'Pak Darto', 'Mbah Yem', 'Pak Kades', 'Bu Ningsih', 'Pak Made'];

/** 'Bu Sari' -> 'bu_sari', for text and portrait lookups. */
export const residentId = (name: string): string => name.toLowerCase().replace(/ /g, '_');

/** Feed is for the player's own animals; residents never order it. */
const FEED = new Set<string>(Object.values(ECONOMY.animals).map((a) => a.feed));

/** Goods the player can produce right now: unlocked, building owned, ingredients obtainable. */
export function makeableGoods(state: GameState): string[] {
  const owned = new Set(state.world.buildings.map((b) => b.definitionId));
  const can = new Set<string>();
  const unlocked = (level: number) => state.level >= level;
  if (owned.has('sawah')) {
    for (const [id, crop] of Object.entries(ECONOMY.crops)) if (unlocked(crop.level)) can.add(id);
  }
  for (const isle of Object.values(ECONOMY.islands)) if (unlocked(isle.level)) can.add(isle.gives);
  // Recipes and animals feed each other, so keep going until nothing new appears.
  for (let added = true; added; ) {
    added = false;
    const offer = (id: string) => {
      if (!can.has(id)) {
        can.add(id);
        added = true;
      }
    };
    for (const [id, recipe] of Object.entries(ECONOMY.recipes)) {
      if (!('gives' in recipe) && unlocked(recipe.level) && owned.has(recipe.at) && Object.keys(recipe.in).every((i) => can.has(i))) {
        offer(id);
      }
    }
    for (const animal of Object.values(ECONOMY.animals)) {
      if (unlocked(animal.level) && owned.has(animal.building) && can.has(animal.feed)) offer(animal.gives);
    }
  }
  return [...can].filter((id) => !FEED.has(id));
}

/** The list price of what an order asks for. */
export const orderValue = (lines: OrderLine[]): number => lines.reduce((sum, l) => sum + priceOf(l.itemId) * l.quantity, 0);

export function orderReward(lines: OrderLine[]): { rewardCurrency: number; rewardXp: number } {
  const value = orderValue(lines);
  return {
    rewardCurrency: Math.max(ECONOMY.ojek.minCoin, Math.round(value * ECONOMY.ojek.coinMultiplier)),
    rewardXp: Math.round(value * ECONOMY.ojek.xpPerCoin),
  };
}

/** mulberry32: small seeded generator, so reloading cannot reroll an order. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrder(seed: number, seq: number, goods: string[], level: number): TownOrder {
  const next = random(seed + Math.imul(seq, 0x9e3779b1));
  const pick = (n: number) => Math.floor(next() * n);
  const pool = [...goods];
  const count = 1 + pick(Math.min(ECONOMY.ojek.maxGoodsPerOrder, pool.length));
  const maxQuantity = 2 + Math.floor(level / 5);
  const lines = Array.from({ length: count }, () => ({
    itemId: pool.splice(pick(pool.length), 1)[0],
    quantity: 1 + pick(maxQuantity),
  }));
  return {
    id: `order_${seq}`,
    resident: RESIDENTS[pick(RESIDENTS.length)],
    lines,
    ...orderReward(lines),
    availableAt: 0,
  };
}

const asked = (order: TownOrder): string => order.lines.map((l) => l.itemId).sort().join('+');

/**
 * The next order that asks for something no other order on the board asks for. With too few
 * goods to differ, the last try stands. `seq` is how far the seeded sequence has been used.
 */
export function differentOrder(
  seed: number,
  seq: number,
  goods: string[],
  level: number,
  board: TownOrder[],
): { order: TownOrder; seq: number } {
  const taken = new Set(board.map(asked));
  let order = generateOrder(seed, seq++, goods, level);
  for (let tries = 0; tries < 40 && taken.has(asked(order)); tries++) order = generateOrder(seed, seq++, goods, level);
  // one slot each while there are neighbours who have none
  const busy = new Set(board.map((o) => o.resident));
  if (busy.has(order.resident)) {
    const free = RESIDENTS.filter((r) => !busy.has(r));
    if (free.length) order = { ...order, resident: free[seq % free.length] };
  }
  return { order, seq };
}

export const orderSlots = (level: number): number =>
  Math.min(
    ECONOMY.ojek.maxOrders,
    ECONOMY.ojek.startOrders + Math.floor(level / ECONOMY.ojek.extraEveryLevels),
  );

/**
 * Keeps the board full and possible: one order per slot, replacing any that asks for
 * something the player can no longer make. Returns the same state when nothing changes.
 */
export function refillOrders(state: GameState): GameState {
  // without a warung the board is paused: what is on it stays
  if (!state.world.buildings.some((b) => b.definitionId === 'warung' && b.readyAt <= state.lastSimAt)) return state;
  const goods = makeableGoods(state);
  const can = new Set(goods);
  let orderSeq = state.orderSeq;
  if (goods.length === 0) return state.orders.length ? { ...state, orders: [] } : state;
  const fresh = (board: TownOrder[], availableAt = 0) => {
    const next = differentOrder(state.orderSeed, orderSeq, goods, state.level, board);
    orderSeq = next.seq;
    return { ...next.order, availableAt };
  };

  const kept = state.orders.filter((o) => o.lines.every((l) => can.has(l.itemId)));
  const orders: TownOrder[] = [];
  for (const o of state.orders) orders.push(kept.includes(o) ? o : fresh([...kept, ...orders], o.availableAt));
  while (orders.length < orderSlots(state.level)) orders.push(fresh(orders));

  const unchanged = orderSeq === state.orderSeq && orders.length === state.orders.length;
  return unchanged ? state : { ...state, orders, orderSeq };
}

export function completeOrder(
  orders: TownOrder[],
  orderId: string,
  inventory: InventoryState,
  nowMs: number,
): { ok: boolean; inventory: InventoryState; order?: TownOrder; error?: string } {
  const order = orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, inventory, error: 'ORDER_NOT_FOUND' };
  if (order.availableAt > nowMs) return { ok: false, inventory, error: 'ORDER_NOT_READY' };

  let next = inventory;
  for (const line of order.lines) {
    const removed = removeItems(next, line.itemId, line.quantity);
    if (!removed.ok) return { ok: false, inventory, error: 'INSUFFICIENT_INPUTS' };
    next = removed.inventory;
  }
  return { ok: true, inventory: next, order };
}
