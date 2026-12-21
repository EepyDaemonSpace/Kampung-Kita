/** Field fertility (GDD §13.2): the same crop tires the soil, a legume and compost rest it. Pure. */
import { ECONOMY } from '@/data/balance/economy';

const S = ECONOMY.soil;

/** Fertility after this planting's changes, 0 to 3. */
export function plantSoil(soil: number, lastCrop: string | undefined, crop: string, compost: boolean): number {
  const next =
    soil + (crop === lastCrop ? S.repeatCrop : 0) + (S.legumes.includes(crop) ? S.legumeBonus : 0) + (compost ? S.compostBonus : 0);
  return Math.max(0, Math.min(S.max, next));
}

export const yieldFor = (soil: number, seasonDelta: number): number => Math.max(1, S.yieldByFertility[soil] + seasonDelta);
