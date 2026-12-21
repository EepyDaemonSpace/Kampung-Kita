/** Timed orders: more koin, and gone if missed, with nothing else lost (GDD v4 §4.4, §6.5). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { removeItems } from '@/domain/inventory/inventory';
import { differentOrder, orderValue, makeableGoods } from '@/domain/orders/orders';
import type { GameState } from '@/domain/world/starterWorld';

const X = ECONOMY.express;

export interface ExpressOrder {
  id: string;
  resident: string;
  lines: Array<{ itemId: string; quantity: number }>;
  rewardCurrency: number;
  rewardXp: number;
  expiresAt: number;
}

export interface ExpressState {
  orders: ExpressOrder[];
  seq: number;
  /** No new order before this, after one was missed. */
  nextAt: number;
}

type Recipes = Record<string, { minutes: number; in: Record<string, number>; gives?: string }>;

/** Minutes from bare field to this good, along its slowest ingredient. */
export function chainMinutes(id: string): number {
  const crop = (ECONOMY.crops as Record<string, { minutes: number }>)[id];
  if (crop) return crop.minutes;
  const recipe = (ECONOMY.recipes as unknown as Recipes)[id];
  if (recipe) return recipe.minutes + Math.max(...Object.keys(recipe.in).map(chainMinutes));
  const animal = Object.values(ECONOMY.animals).find((a) => a.gives === id);
  if (animal) return animal.minutes + chainMinutes(animal.feed);
  // island goods take a voyage: never in an express order
  return Number.POSITIVE_INFINITY;
}

/** Twice the longest chain, within the shortest and longest an express order may run. */
export const expressDurationMs = (goods: string[]): number =>
  Math.min(X.maxMinutes, Math.max(X.minMinutes, 2 * Math.max(...goods.map(chainMinutes)))) * 60_000;

/** Drops the missed ones and, once the wait is over, fills the free places. */
export function refreshExpress(state: GameState): GameState {
  const now = state.lastSimAt;
  const kept = state.express.orders.filter((o) => o.expiresAt > now);
  const missed = kept.length < state.express.orders.length;
  const nextAt = missed ? Math.max(...state.express.orders.filter((o) => o.expiresAt <= now).map((o) => o.expiresAt)) + X.cooldownMinutes * 60_000 : state.express.nextAt;
  // like every order, they are picked up at the warung
  const open = state.level >= X.level && state.world.buildings.some((b) => b.definitionId === 'warung');
  const goods = open ? makeableGoods(state).filter((id) => state.known.includes(id) && chainMinutes(id) <= X.maxChainMinutes) : [];

  const orders = [...kept];
  let { seq } = state.express;
  while (goods.length > 0 && now >= nextAt && orders.length < X.slots) {
    // like the order board: no two ask for the same goods, one neighbour each
    const drawn = differentOrder(state.orderSeed + X.seedSalt, seq, goods, state.level, orders.map((o) => ({ ...o, availableAt: 0 })));
    const base = drawn.order;
    seq = drawn.seq;
    orders.push({
      id: `express_${base.id}`,
      resident: base.resident,
      lines: base.lines,
      // no floor: a small ask pays a small sum
      rewardCurrency: Math.round(orderValue(base.lines) * ECONOMY.ojek.coinMultiplier * X.payMultiplier),
      rewardXp: Math.round(base.rewardXp * X.payMultiplier),
      expiresAt: now + expressDurationMs(base.lines.map((l) => l.itemId)),
    });
  }
  if (!missed && seq === state.express.seq) return state;
  return { ...state, express: { orders, seq, nextAt } };
}

export function fillExpress(state: GameState, id: string): { ok: boolean; state: GameState; order?: ExpressOrder; error?: 'ORDER_NOT_FOUND' | 'INSUFFICIENT_INPUTS' } {
  const order = state.express.orders.find((o) => o.id === id && o.expiresAt > state.lastSimAt);
  if (!order) return { ok: false, state, error: 'ORDER_NOT_FOUND' };
  let inventory = state.inventory;
  for (const line of order.lines) {
    const taken = removeItems(inventory, line.itemId, line.quantity);
    if (!taken.ok) return { ok: false, state, error: 'INSUFFICIENT_INPUTS' };
    inventory = taken.inventory;
  }
  return {
    ok: true,
    order,
    state: {
      ...state,
      inventory,
      currency: state.currency + order.rewardCurrency,
      express: { ...state.express, orders: state.express.orders.filter((o) => o.id !== id) },
    },
  };
}
