/**
 * Day and night on the game's own clock (GDD v4 §4.8): the day is for farming,
 * the night for trading. Pure; every effect reads the same moment the command carries.
 */
import { ECONOMY } from '@/data/balance/economy';
import { isBuilt } from '@/domain/town/construction';
import type { GameState } from '@/domain/world/starterWorld';

const C = ECONOMY.cycle;
const DAY = C.dayMinutes * 60_000;
const NIGHT = C.nightMinutes * 60_000;
const into = (ms: number): number => ((ms % (DAY + NIGHT)) + DAY + NIGHT) % (DAY + NIGHT);

export const isNight = (ms: number): boolean => into(ms) >= DAY;

/** How long until the sun sets, or rises. */
export const msUntilChange = (ms: number): number => (isNight(ms) ? DAY + NIGHT : DAY) - into(ms);

/** The game moment as a minute of a 24 hour sky: 06:00 to 18:00 is day. */
export function gameMinuteOfDay(ms: number): number {
  const at = into(ms);
  return at < DAY ? 360 + (720 * at) / DAY : (1080 + (720 * (at - DAY)) / NIGHT) % 1440;
}

/** A young town is left alone until the basics are learnt. */
export const cycleOn = (state: GameState): boolean => state.level >= C.fromLevel;

/** A watch post and a lamp let the fields be worked after dark. */
export function townLit(state: GameState): boolean {
  const standing = state.world.buildings.filter((b) => isBuilt(b, state.lastSimAt));
  return standing.some((b) => b.definitionId === 'pos_ronda') && standing.filter((b) => b.definitionId === 'deco_lamp').length >= C.lamps;
}

/** What a crop sown at this moment multiplies its growing time by. */
export function cropCycleFactor(state: GameState, atMs: number = state.lastSimAt): number {
  if (!cycleOn(state)) return 1;
  if (!isNight(atMs)) return 1 - C.dayCropFaster;
  return 1 + C.nightCropSlower * (townLit(state) ? C.litSlowFactor : 1);
}

const cooked = (itemId: string): boolean => {
  const recipe = (ECONOMY.recipes as Record<string, { at: string }>)[itemId];
  return recipe !== undefined && (C.cookedAt as string[]).includes(recipe.at);
};

/** The night market pays more for food and drink from the kitchens. */
export const nightPriceFactor = (state: GameState, itemId: string): number =>
  cycleOn(state) && isNight(state.lastSimAt) && cooked(itemId) ? 1 + C.nightFoodBonus : 1;

/** Extra units a collection gives after dark: fish bite at night. */
export const nightExtra = (state: GameState, itemId: string): number =>
  cycleOn(state) && isNight(state.lastSimAt) ? ((C.nightExtra as Record<string, number>)[itemId] ?? 0) : 0;
