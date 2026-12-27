/**
 * Where each piece of a building effect is at a given moment. Pure and driven by the clock, so a redraw of the town
 * never restarts or jumps an animation.
 */
import type { FxKind } from '@/data/assets/effects';

export type PieceKind = Exclude<FxKind, 'flag' | 'pole'>;

/** `dx`, `dy` and `size` are shares of the picture's width; `squash` is height over width. */
export interface FxPiece {
  dx: number;
  dy: number;
  size: number;
  squash: number;
  alpha: number;
  angle: number;
}

/** How each kind looks: its texture, colour, how many pieces and how long one round takes. */
export const FX_STYLE: Record<PieceKind, { texture: string; tint: number; pieces: number; period: number; add?: boolean }> = {
  smoke: { texture: 'kk_puff', tint: 0xf3ead3, pieces: 3, period: 3200 },
  steam: { texture: 'kk_puff', tint: 0xffffff, pieces: 3, period: 1800 },
  fire: { texture: 'kk_window', tint: 0xff9a3c, pieces: 1, period: 900, add: true },
  ripple: { texture: 'kk_ring', tint: 0xffffff, pieces: 2, period: 2600 },
  glint: { texture: 'kk_star', tint: 0xfff6c8, pieces: 1, period: 3400, add: true },
  butterfly: { texture: 'kk_butterfly', tint: 0xffffff, pieces: 1, period: 7000 },
  leaf: { texture: 'kk_leaf', tint: 0x8fbf2f, pieces: 1, period: 4200 },
  spray: { texture: 'kk_puff', tint: 0xd8f6ff, pieces: 7, period: 1100 },
  bird: { texture: 'kk_bird', tint: 0xfffdf4, pieces: 3, period: 11000 },
};

/** Piece `i` of a `kind` effect at `time` ms; `seed` keeps neighbours out of step. */
export function fxPiece(kind: PieceKind, time: number, i: number, seed: number): FxPiece {
  const { pieces, period } = FX_STYLE[kind];
  const t = (((time / period + i / pieces + seed * 0.37) % 1) + 1) % 1;
  const turn = t * Math.PI * 2;
  const piece = { dx: 0, dy: 0, size: 0, squash: 1, alpha: 1, angle: 0 };
  if (kind === 'smoke') return { ...piece, dx: 0.04 * t, dy: -0.14 * t, size: 0.025 + 0.05 * t, alpha: 0.75 * Math.sin(Math.PI * t) };
  if (kind === 'steam') return { ...piece, dx: 0.012 * Math.sin(turn), dy: -0.08 * t, size: 0.018 + 0.028 * t, alpha: 0.7 * Math.sin(Math.PI * t) };
  if (kind === 'fire') {
    const flicker = Math.sin(turn * 3) * Math.sin(turn * 7 + seed);
    return { ...piece, size: 0.09 + 0.02 * flicker, alpha: 0.75 + 0.25 * flicker };
  }
  if (kind === 'ripple') return { ...piece, size: 0.02 + 0.09 * t, squash: 0.5, alpha: 0.8 * (1 - t) };
  if (kind === 'glint') {
    // a short twinkle, then nothing for most of the round
    const shine = t < 0.25 ? Math.sin((t / 0.25) * Math.PI) : 0;
    return { ...piece, size: 0.07 * shine, alpha: shine, angle: 360 * t };
  }
  if (kind === 'butterfly') {
    const wing = 0.35 + 0.65 * Math.abs(Math.sin(time / 70 + seed));
    return { ...piece, dx: 0.07 * Math.sin(turn), dy: 0.035 * Math.sin(turn * 3) - 0.03, size: 0.045 * wing, squash: 1 / wing, angle: 20 * Math.cos(turn) };
  }
  if (kind === 'spray') {
    // drops thrown up and out of the fountain, falling back
    return { ...piece, dx: 0.04 * Math.cos(i * 2.4) * t, dy: -0.11 * t + 0.14 * t * t, size: 0.012 + 0.006 * t, alpha: 1 - t * t };
  }
  if (kind === 'bird') {
    // circling high up, wings beating
    const wing = 0.6 + 0.4 * Math.abs(Math.sin(time / 120 + i * 2));
    return { ...piece, dx: 0.17 * Math.cos(turn), dy: 0.045 * Math.sin(turn) + 0.015 * i, size: 0.032, squash: wing };
  }
  // a leaf falls from the tree, rocking, and fades before it lands
  return { ...piece, dx: 0.025 * Math.sin(turn * 2) + 0.03 * t, dy: 0.17 * t, size: 0.03, squash: 0.6, alpha: Math.min(1, 4 * Math.sin(Math.PI * t)), angle: 60 * Math.sin(turn * 2) };
}

/** How far the flag is lifted `along` its width (0 at the pole, 1 at the tip), as a share of that width. */
// only ever lifted: dipping would uncover the top edge of the flag painted underneath
export const flagShift = (time: number, along: number): number => 0.05 * along * (1 + Math.sin(time / 260 - along * 5));
