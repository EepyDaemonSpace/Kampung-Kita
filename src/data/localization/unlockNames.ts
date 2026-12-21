import { ECONOMY } from '@/data/balance/economy';

/** Translation key for an unlock id from economy.json (a good, building, animal or feature). */
export function unlockNameKey(id: string): string {
  if (id in ECONOMY.crops || id in ECONOMY.recipes) return `item.${id}`;
  if (id in ECONOMY.workshops || id in ECONOMY.community) return `building.${id}`;
  const animal = ({ ...ECONOMY.animals, ...ECONOMY.park } as Record<string, { building: string }>)[id];
  return animal ? `building.${animal.building}` : `feature.${id}`;
}
