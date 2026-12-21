/**
 * The animals that live in each pen: their picture, how big, where the yard is
 * (in pixels from the middle of the building) and how they move.
 */
export interface Critter {
  art: string;
  size: number;
  yard: { x: number; y: number; rx: number; ry: number };
  /** Height of the little hop in each step. */
  hop: number;
  /** Milliseconds for one round of the yard. */
  round: number;
}

export const CRITTERS: Record<string, Critter> = {
  kandang_ayam: { art: 'critter_ayam', size: 18, yard: { x: 10, y: -5, rx: 16, ry: 7 }, hop: 2, round: 9000 },
  kandang_sapi: { art: 'critter_sapi', size: 30, yard: { x: 10, y: 2, rx: 14, ry: 5 }, hop: 0.5, round: 22_000 },
  kolam_lele: { art: 'critter_lele', size: 16, yard: { x: 13, y: -8, rx: 16, ry: 7 }, hop: 0, round: 7000 },
  kandang_komodo: { art: 'critter_komodo', size: 30, yard: { x: 0, y: 1, rx: 18, ry: 8 }, hop: 0.5, round: 26_000 },
  kandang_jalak: { art: 'critter_jalak_bali', size: 14, yard: { x: -3, y: -18, rx: 12, ry: 8 }, hop: 4, round: 5000 },
  kandang_orangutan: { art: 'critter_orangutan', size: 26, yard: { x: 14, y: -5, rx: 14, ry: 6 }, hop: 2, round: 16_000 },
  kandang_anoa: { art: 'critter_anoa', size: 30, yard: { x: 12, y: -2, rx: 10, ry: 5 }, hop: 0.5, round: 20_000 },
};

/**
 * Where the `index`th animal of a pen is at `time`. It ambles round its yard;
 * a hungry one waits where it stands.
 */
export function critterPose(critter: Critter, index: number, time: number, moving: boolean): { x: number; y: number; facingLeft: boolean } {
  const { yard, round, hop } = critter;
  // each animal starts a different way round, on its own slightly smaller circle
  const reach = 1 - (index % 3) * 0.22;
  const angle = index * 2.3 + (moving ? (time / round) * Math.PI * 2 : 0);
  const step = moving ? Math.abs(Math.sin(time / 160 + index)) * hop : 0;
  return {
    x: yard.x + Math.cos(angle) * yard.rx * reach,
    y: yard.y + Math.sin(angle) * yard.ry * reach - step,
    facingLeft: Math.sin(angle) > 0,
  };
}
