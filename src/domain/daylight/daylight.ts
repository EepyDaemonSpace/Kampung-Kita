/** The light of the player's own day (GDD §13.11). Looks only. Pure. */
import { ECONOMY } from '@/data/balance/economy';

const D = ECONOMY.daylight;
const minutes = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
const KEYS = D.keys.map((k) => ({ at: minutes(k.at), tint: parseInt(k.tint.slice(1), 16), alpha: k.alpha }));

const mix = (a: number, b: number, t: number): number =>
  [16, 8, 0].reduce((out, shift) => {
    const from = (a >> shift) & 255;
    return out | (Math.round(from + (((b >> shift) & 255) - from) * t) << shift);
  }, 0);

export function daylightAt(minuteOfDay: number): { tint: number; alpha: number; glow: boolean } {
  const after = KEYS.findIndex((k) => k.at > minuteOfDay);
  const next = KEYS[after === -1 ? 0 : after];
  const prev = KEYS[(after === -1 ? KEYS.length : after || KEYS.length) - 1];
  const span = (next.at - prev.at + 1440) % 1440;
  const t = span ? ((minuteOfDay - prev.at + 1440) % 1440) / span : 0;
  const glow = minuteOfDay >= minutes(D.glowFrom) || minuteOfDay < minutes(D.glowUntil);
  // an empty wash has no colour of its own: take the one it is heading to or from
  const tint = mix(prev.alpha ? prev.tint : next.tint, next.alpha ? next.tint : prev.tint, t);
  return { tint, alpha: prev.alpha + (next.alpha - prev.alpha) * t, glow };
}
