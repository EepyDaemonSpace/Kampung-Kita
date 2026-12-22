import { ECONOMY, xpOf } from '@/data/balance/economy';

export interface RecipeDefinition {
  id: string;
  nameKey: string;
  buildingTypeId: string;
  inputs: Array<{ itemId: string; quantity: number }>;
  /** Raw materials a batch uses up (wood, bamboo, stone): they come from material storage, not the lumbung. */
  materialInputs: Record<string, number>;
  outputs: Array<{ itemId: string; quantity: number }>;
  durationMs: number;
  xpReward: number;
  unlockLevel: number;
}

/** Built from src/data/balance/economy.json; a recipe's id is the good it makes. */
export const STARTER_RECIPES: Record<string, RecipeDefinition> = Object.fromEntries(
  Object.entries(ECONOMY.recipes).map(([id, r]) => {
    const outQty = (r as { outQty?: number }).outQty ?? 1;
    const gives = (r as { gives?: string }).gives;
    return [
      id,
      {
        id,
        nameKey: `item.${id}`,
        buildingTypeId: r.at,
        inputs: Object.entries(r.in).map(([itemId, quantity]) => ({ itemId, quantity: quantity as number })),
        materialInputs: { ...((r as { inMaterials?: Record<string, number> }).inMaterials ?? {}) },
        outputs: [{ itemId: gives ?? id, quantity: outQty }],
        durationMs: r.minutes * 60_000,
        // a dig has no good to take its XP from
        xpReward: gives ? Math.round(1.5 * Math.sqrt(r.minutes)) + 1 : xpOf(id) * outQty,
        unlockLevel: r.level,
      },
    ];
  }),
);
