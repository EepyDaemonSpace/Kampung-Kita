/** Egrets over the fields once Sawah Utara is claimed (GDD v4 §4.7): they stand a while, then fly to another field. */

/** A perch other than the one the egret is on, given a roll in [0, 1); the only one when there is just one. */
export function pickPerch(count: number, current: number, roll: () => number): number {
  if (count <= 1) return 0;
  const next = Math.floor(roll() * (count - 1));
  return next >= current ? next + 1 : next;
}

/** Where an egret is `t` (0 to 1) of the way along a flight between two perches: a gentle arch, highest in the middle. */
export function flightAt(from: { x: number; y: number }, to: { x: number; y: number }, t: number, lift = 40): { x: number; y: number } {
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * lift };
}
