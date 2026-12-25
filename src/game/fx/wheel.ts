/** The rice mills' water wheels: cut from the mill pictures and laid back over them so they can turn (GDD v4 §9). */

export interface MillWheel {
  /** Centre, as fractions of the picture's size. */
  x: number;
  y: number;
  /** Long and short half axes of the wheel as seen, as fractions of the picture's width. */
  long: number;
  short: number;
  /** How far the long axis leans, in radians. */
  lean: number;
  /** Where the moving water lies over the picture, as fractions of its size. */
  water: { x: number; y: number; w: number; h: number };
}

/** Frames side by side in each fx_water strip. */
export const WATER_FRAMES = 8;

/** By texture key. The same ellipses, in picture pixels, are in tools/asset-pipeline/mill_wheel.py. */
export const MILL_WHEELS: Record<string, MillWheel> = {
  bldg_rice_mill: { x: 236.3 / 693, y: 202.8 / 421, long: 56.7 / 693, short: 39.2 / 693, lean: 1.028, water: { x: 259 / 693, y: 157 / 421, w: 76 / 693, h: 106 / 421 } },
  up_penggilingan: { x: 167.2 / 691, y: 224.4 / 442, long: 64.5 / 691, short: 47.9 / 691, lean: 1.11, water: { x: 96 / 691, y: 236 / 442, w: 140 / 691, h: 77 / 442 } },
};

/** Radians a millisecond: slow while the mill idles, brisk while it works. */
export const wheelSpeed = (busy: boolean): number => (busy ? 0.0016 : 0.0005);
