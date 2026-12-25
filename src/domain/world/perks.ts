/**
 * What a claimed district gives the village for good (GDD v4 §4.7). Each perk reads `economy.json` → `perks`
 * and only ever adds: nothing here takes anything away. Pure.
 */
import { wallClock } from '@/shared/calendar';
import { ECONOMY } from '@/data/balance/economy';
import { baseId } from '@/domain/inventory/inventory';
import type { GameState } from '@/domain/world/starterWorld';
import type { DistrictId } from '@/domain/world/districts';

const P = ECONOMY.perks;
type Claimed = Pick<GameState, 'districtsDone'>;

export const hasPerk = (state: Claimed, district: DistrictId): boolean => state.districtsDone.includes(district);

/** Sawah Utara: more of the farm counts as tended. */
export const fieldCareBonus = (state: Claimed): number => (hasPerk(state, 'sawah_utara') ? P.sawah_utara.fieldCare : 0);

/** Tepi Sungai: the water mill makes the rice mill quicker. A multiplier on a batch's time. */
export const millSpeed = (state: Claimed, workshop: string): number => (hasPerk(state, 'tepi_sungai') && workshop === 'penggilingan' ? 1 - P.tepi_sungai.millSpeed : 1);

/** Tepi Sungai: the pond gives one fish more. */
export const pondFish = (state: Claimed, itemId: string): number => (hasPerk(state, 'tepi_sungai') && itemId === 'lele' ? P.tepi_sungai.pondFish : 0);

/** Pasar Lama: on Saturday and Sunday goods sell for more. A multiplier on koin. */
export const marketDayFactor = (state: Pick<GameState, 'districtsDone' | 'lastSimAt'>): number =>
  hasPerk(state, 'pasar_lama') && [0, 6].includes(wallClock(state.lastSimAt).getUTCDay()) ? 1 + P.pasar_lama.marketDay : 1;

/** Pelabuhan: the second crate, more goods from every voyage. */
export const pinisiExtra = (state: Claimed): number => (hasPerk(state, 'pelabuhan') ? P.pelabuhan.pinisiCrate : 0);

/** Kaki Gunung: coffee and tea sell for more. A multiplier on koin. */
export const coffeeTeaFactor = (state: Claimed, itemId: string): number =>
  hasPerk(state, 'kaki_gunung') && (P.kaki_gunung.goods as string[]).includes(baseId(itemId)) ? 1 + P.kaki_gunung.coffeeTea : 1;

/** A building a district reward opens, until that reward is claimed. */
export const perkLocked = (state: Claimed, definitionId: string): boolean => {
  const community = ECONOMY.community as Record<string, { perk?: string }>;
  const needs = community[definitionId]?.perk;
  return Boolean(needs) && !state.districtsDone.includes(needs as string);
};
