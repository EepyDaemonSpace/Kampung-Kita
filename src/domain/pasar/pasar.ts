import { wallClock } from '@/shared/calendar';
import { hasProject } from '@/domain/projects/projects';
import { ECONOMY, priceOf } from '@/data/balance/economy';
import { makeableGoods, random } from '@/domain/orders/orders';
import type { GameState } from '@/domain/world/starterWorld';

export interface MarketOffer {
  /** `buy`: the player buys a material. `sell`: the market buys the player's goods. */
  kind: 'buy' | 'sell';
  itemId: string;
  quantity: number;
  price: number;
  taken: boolean;
}

export interface MarketState {
  day: number;
  offers: MarketOffer[];
}

/** The player's local calendar day as yyyymmdd; daily lists roll over at their midnight. */
export function dayKey(ms: number): number {
  const d = wallClock(ms);
  return d.getUTCFullYear() * 10_000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}

/** Writes today's offers once a day; they are stored, so a reload cannot reroll them. */
export function refreshMarket(state: GameState): GameState {
  if (state.level < ECONOMY.features.pasar.level) return state;
  const day = dayKey(state.lastSimAt);
  if (state.market.day === day) return state;
  const goods = makeableGoods(state);
  const next = random(state.orderSeed + day);
  const pick = <T,>(list: T[]) => list[Math.floor(next() * list.length)];
  const materials = [...ECONOMY.barn.materials, ...ECONOMY.expansion.materials];

  const offers: MarketOffer[] = [];
  for (let i = 0; i < ECONOMY.pasar.buyOffers; i++) {
    offers.push({ kind: 'buy', itemId: pick(materials), quantity: 1, price: ECONOMY.pasar.materialPrice, taken: false });
  }
  for (let i = 0; goods.length > 0 && i < ECONOMY.pasar.sellOffers + (hasProject(state, 'pasar_besar') ? ECONOMY.projects.pasar_besar.extraOffers : 0) + (hasProject(state, 'alun_alun') ? ECONOMY.projects.alun_alun.extraOffers : 0); i++) {
    const itemId = pick(goods);
    const quantity = 1 + Math.floor(next() * ECONOMY.pasar.maxSellQty);
    offers.push({ kind: 'sell', itemId, quantity, price: priceOf(itemId) * quantity, taken: false });
  }
  return { ...state, market: { day, offers } };
}
