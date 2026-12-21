import { ECONOMY, xpOf } from '@/data/balance/economy';

export interface CropDefinition {
  id: string;
  displayNameKey: string;
  plantingCost: number;
  growthDurationMs: number;
  harvestItemId: string;
  harvestQuantity: number;
  /** XP for each unit harvested (GDD §4.1). */
  xpReward: number;
  unlockLevel: number;
}

/** Built from src/data/balance/economy.json. */
export const STARTER_CROPS: Record<string, CropDefinition> = Object.fromEntries(
  Object.entries(ECONOMY.crops).map(([id, c]) => [
    id,
    {
      id,
      displayNameKey: `item.${id}`,
      plantingCost: c.seed,
      growthDurationMs: c.minutes * 60_000,
      harvestItemId: id,
      harvestQuantity: c.yield,
      xpReward: xpOf(id),
      unlockLevel: c.level,
    },
  ]),
);
