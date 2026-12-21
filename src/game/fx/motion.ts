/** The small curves that make the map feel alive (GDD v4 §9). Pure, so they can be tested. */

export const POP_MS = 420;

/** A building lands: squashed flat, a stretch past its height, then still. `ms` since it landed. */
export function popScale(ms: number): { x: number; y: number } {
  if (ms >= POP_MS) return { x: 1, y: 1 };
  const t = ms / POP_MS;
  const spring = Math.cos(t * Math.PI * 2.5) * (1 - t);
  return { x: 1 + 0.25 * spring, y: 1 - 0.35 * spring };
}

/** A lean of at most 2.5 degrees, out of step with the neighbours. */
export const sway = (ms: number, phase: number): number => Math.sin(ms / 900 + phase * 1.7) * 2.5;

/** A working workshop breathes: a slow 2% rise and fall. */
export const breathe = (ms: number, phase: number): number => 1 + Math.sin(ms / 420 + phase) * 0.02;
