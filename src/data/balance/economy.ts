/**
 * The game's balance values, read from src/data/balance/economy.json (GDD v3, ADR-0004).
 * Prices and XP follow the GDD §6 formulas; tools/balance/check_economy.py applies the same
 * ones and writes levels.json.
 */
import data from './economy.json';
import levels from './levels.json';

export const ECONOMY = data;
export const LEVEL_XP: readonly number[] = levels;

export type GoodId =
  | 'garam'
  | 'kakao'
  | 'sagu'
  | keyof typeof data.crops
  | keyof typeof data.recipes
  | 'telur'
  | 'susu'
  | 'lele';

interface Good {
  price: number;
  xp: number;
  level: number;
  minutes: number;
}

interface Recipe {
  level: number;
  at: string;
  minutes: number;
  in: Record<string, number>;
  outQty?: number;
  /** A mine dig: it gives this material instead of a good of its own name. */
  gives?: string;
}

const goods = new Map<string, Good>();

for (const [id, c] of Object.entries(data.crops)) {
  goods.set(id, {
    // slower crops earn less per minute than rice, but never a small fraction of it
    price: Math.round((c.seed + 3.36 * c.minutes ** 0.75) / 2),
    xp: Math.max(1, Math.round(c.minutes ** 0.75 / 3.36)),
    level: c.level,
    minutes: c.minutes,
  });
}

// Island goods come home by boat at a set price (GDD §18.2).
for (const isle of Object.values(data.islands)) {
  goods.set(isle.gives, { price: isle.price, xp: 0, level: isle.level, minutes: isle.hours * 60 });
}

// Recipes and animal products price from their inputs, so resolve them in dependency order.
const recipes: Array<[string, Recipe]> = (Object.entries(data.recipes) as unknown as Array<[string, Recipe]>).filter(([, r]) => !r.gives);
const animals = Object.values(data.animals);
for (let pass = 0; pass < recipes.length + animals.length; pass++) {
  for (const [id, r] of recipes) {
    const inputs = Object.entries(r.in);
    if (goods.has(id) || !inputs.every(([i]) => goods.has(i))) continue;
    const cost = inputs.reduce((sum, [i, q]) => sum + goods.get(i)!.price * q, 0);
    goods.set(id, {
      // a dish is always worth a third more than what went into it
      price: Math.round((cost * 1.35 + 5 * Math.sqrt(r.minutes)) / (r.outQty ?? 1)),
      xp: Math.round(1.5 * Math.sqrt(r.minutes)) + 1,
      level: r.level,
      minutes: r.minutes,
    });
  }
  for (const a of animals) {
    if (goods.has(a.gives) || !goods.has(a.feed)) continue;
    goods.set(a.gives, {
      price: Math.round(goods.get(a.feed)!.price + 4 * Math.sqrt(a.minutes)),
      xp: Math.round(Math.sqrt(a.minutes)),
      level: a.level,
      minutes: a.minutes,
    });
  }
}

export const GOOD_IDS: readonly string[] = [...goods.keys()];

function good(id: string): Good {
  const found = goods.get(id);
  if (!found) throw new Error(`Unknown good: ${id}`);
  return found;
}

/** The building a good comes out of: a field, an animal pen or a workshop. */
export function sourceOf(id: string): string {
  const isle = Object.entries(data.islands).find(([, i]) => i.gives === id);
  if (isle) return `pinisi_${isle[0]}`;
  const animal = Object.values(data.animals).find((a) => a.gives === id);
  return animal?.building ?? (data.recipes as Record<string, { at: string }>)[id]?.at ?? 'sawah';
}

export const priceOf = (id: string): number => good(id).price;
export const xpOf = (id: string): number => good(id).xp;
export const levelOf = (id: string): number => good(id).level;

/** Ids of everything that first appears at `level`. */
export function unlocksAt(level: number): string[] {
  const groups = [data.crops, data.recipes, data.animals, data.park, data.workshops, data.community, data.features];
  return groups.flatMap((group) =>
    Object.entries(group as Record<string, { level: number }>)
      .filter(([, v]) => v.level === level)
      .map(([id]) => id),
  );
}


/** Price of the next house when `built` already stand (GDD §4.7). */
export const houseCost = (built: number): number =>
  Math.round(data.house.baseCost * data.house.costGrowth ** built);

/** What the lumbung pays for goods sold straight from storage (GDD §6). */
export const sellValue = (id: string, quantity: number): number =>
  Math.floor(priceOf(id.replace('*', '')) * data.sellFromBarnMultiplier) *
  quantity *
  (id.endsWith('*') ? data.quality.priceMultiplier : 1);

/** Price of one more queue slot for a workshop that has `slots` (GDD §4.3). */
export const slotCost = (slots: number): number =>
  data.queue.slotCost * (slots + 1 - data.queue.startSlots);

/** Logging materials paid on reaching a level. */
export function levelUpMaterials(level: number): Record<string, number> {
  const { materials, perLevelUp } = data.levelRewards;
  const reward: Record<string, number> = {};
  for (let i = 0; i < perLevelUp; i++) {
    const id = materials[(level * perLevelUp + i) % materials.length];
    reward[id] = (reward[id] ?? 0) + 1;
  }
  return reward;
}

/** Of each building material, for the next lumbung upgrade from `capacity` (GDD §4.4). */
export const lumbungNeed = (capacity: number): number =>
  data.barn.firstNeed +
  Math.max(0, Math.floor((capacity - data.start.barnCapacity) / data.barn.step));
