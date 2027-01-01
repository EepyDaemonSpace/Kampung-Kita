/** The weather changes every few hours. Pure: the server replays it. */
import { ECONOMY } from '@/data/balance/economy';
import { random } from '@/domain/orders/orders';

const W = ECONOMY.weather;
export type Weather = 'cerah' | 'berawan' | 'hujan' | 'panas';

export function weatherAt(atMs: number): Weather {
  const odds = Object.entries(W.odds);
  let roll = random(Math.floor(atMs / (W.blockHours * 3_600_000)))() * odds.reduce((sum, [, n]) => sum + n, 0);
  return (odds.find(([, n]) => (roll -= n) < 0) ?? odds[0])[0] as Weather;
}

/** Crops planted while it rains ripen sooner; fixed at planting, so running timers never jump. */
export const cropWeatherFactor = (atMs: number): number => (weatherAt(atMs) === 'hujan' ? W.rainGrowthFactor : 1);
