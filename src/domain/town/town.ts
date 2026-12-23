import { ECONOMY } from '@/data/balance/economy';
import type { PlacedBuilding } from '@/domain/world/types';

const COMMUNITY = ECONOMY.community as Record<string, { level: number; capBonus: number; perk?: string }>;

/** How many people the town has room for: a base plus each community building (GDD §4.7). */
export function populationCap(buildings: PlacedBuilding[]): number {
  return buildings.reduce(
    (cap, b) => cap + (COMMUNITY[b.definitionId]?.capBonus ?? 0),
    ECONOMY.start.basePopulationCap,
  );
}

/** The next community building a player at `level` could add to raise the limit. */
export function nextCapBuilding(buildings: PlacedBuilding[], level: number): string | undefined {
  const owned = new Set(buildings.map((b) => b.definitionId));
  return Object.entries(COMMUNITY).find(([id, c]) => !c.perk && !owned.has(id) && level >= c.level)?.[0];
}
