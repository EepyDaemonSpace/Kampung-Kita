/** What the current level and season mean for this town's fields and orders. Pure. */
import { ECONOMY, priceOf, sellValue } from '@/data/balance/economy';
import { baseId, specialNeeded } from '@/domain/inventory/inventory';
import { priceFactor } from '@/domain/market/prices';
import { nightPriceFactor } from '@/domain/daylight/cycle';
import { warungBonus } from '@/domain/town/bonuses';
import { plantSoil, yieldFor } from '@/domain/soil/soil';
import { streakBonus } from '@/domain/daily/streak';
import { danaBonus } from '@/domain/projects/dana';
import { coffeeTeaFactor, marketDayFactor } from '@/domain/world/perks';
import { hasProject } from '@/domain/projects/projects';
import { orderTrustBonus } from '@/domain/trust/trust';
import { seasonAt, seasonDelta, seasonPrice, type Season } from './season';
import type { CropPlotState } from '@/domain/farming/farming';
import type { TownOrder } from '@/domain/orders/orders';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';

export const soilMatters = (state: GameState): boolean => state.level >= ECONOMY.introducedAtLevel.soil;

/** A field's fertility before planting; new ground that logging found rich starts at the best. */
export const startSoil = (state: GameState, plot: CropPlotState, field: PlacedBuilding | undefined): number =>
  plot.soil ?? (field && state.world.terrain[field.originY][field.originX] === 'fertile' ? ECONOMY.soil.max : ECONOMY.soil.start);

export const currentSeason = (state: GameState): Season | null =>
  state.seasonAnchor === null ? null : seasonAt(state.seasonAnchor, state.lastSimAt);

/** What planting this crop here would do, decided now so the picker shows what will grow. */
export function planting(state: GameState, plot: CropPlotState, field: PlacedBuilding | undefined, cropId: string, compost: boolean) {
  const useCompost = compost && state.compost > 0 && soilMatters(state);
  const soil = plantSoil(startSoil(state, plot, field), plot.lastCrop, cropId, useCompost);
  const season = currentSeason(state);
  let delta = season ? seasonDelta(season, cropId) : 0;
  // irrigation: no dry-season penalty, and the crops that love the rains get them all year
  if (season === 'kemarau' && hasProject(state, 'irigasi')) delta = Math.max(delta, seasonDelta('hujan', cropId), 0);
  const units = soilMatters(state) ? yieldFor(soil, delta) : Math.max(1, ECONOMY.crops[cropId as keyof typeof ECONOMY.crops].yield + delta);
  const special = state.level >= ECONOMY.introducedAtLevel.quality && soil >= ECONOMY.quality.fertilityForSpecialHarvest;
  return { soil, units, useCompost, special };
}

/** The list value of goods sold today: season, price drop and starred units included. */
export function marketValue(state: GameState, good: string, quantity: number, special = 0): number {
  const season = currentSeason(state);
  return (
    priceOf(good) *
    (quantity + special * (ECONOMY.quality.priceMultiplier - 1)) *
    (season ? seasonPrice(season, good) : 1) *
    priceFactor(state, good, quantity) *
    nightPriceFactor(state, good)
  );
}

/** Koin for selling to the lumbung. */
export function sellPay(state: GameState, itemId: string, quantity: number): number {
  const good = baseId(itemId);
  const season = currentSeason(state);
  return Math.round(sellValue(itemId, quantity) * (season ? seasonPrice(season, good) : 1) * priceFactor(state, good, quantity) * nightPriceFactor(state, good) * marketDayFactor(state) * coffeeTeaFactor(state, good));
}

/** An order's koin today: prices, starred goods it would take, nearby houses and trust. */
export function orderPay(state: GameState, order: TownOrder): number {
  const list = order.lines.reduce((sum, l) => sum + priceOf(l.itemId) * l.quantity, 0);
  const today = order.lines.reduce((sum, l) => sum + marketValue(state, l.itemId, l.quantity, specialNeeded(state.inventory, l.itemId, l.quantity)), 0);
  const lift = list ? today / list : 1;
  return Math.round(order.rewardCurrency * lift * (1 + warungBonus(state.world, state.lastSimAt)) * (1 + orderTrustBonus(state, order.resident)) * (1 + streakBonus(state)) * (1 + danaBonus(state)));
}

/** Koin for a pasar stall that buys: the day's offer at today's price. */
export function offerPay(state: GameState, offer: { itemId: string; quantity: number; price: number }): number {
  const special = specialNeeded(state.inventory, offer.itemId, offer.quantity);
  return Math.round(offer.price * (1 + (special * (ECONOMY.quality.priceMultiplier - 1)) / offer.quantity) * priceFactor(state, offer.itemId, offer.quantity));
}
