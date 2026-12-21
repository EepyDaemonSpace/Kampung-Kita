import { GOOD_IDS, levelOf, priceOf } from '@/data/balance/economy';

export interface ItemDefinition {
  id: string;
  nameKey: string;
  baseValue: number; // Integer Koin
  unlockLevel: number;
  iconKey: string;
}

export const STARTER_ITEMS: Record<string, ItemDefinition> = Object.fromEntries(
  GOOD_IDS.map((id) => [
    id,
    { id, nameKey: `item.${id}`, baseValue: priceOf(id), unlockLevel: levelOf(id), iconKey: `icon_${id}` },
  ]),
);
