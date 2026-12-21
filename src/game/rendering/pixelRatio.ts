/** Device pixels per CSS pixel, capped at 2 so a phone does not draw nine times the pixels. */
export const PIXEL_RATIO = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
